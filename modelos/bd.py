"""Persistencia en Microsoft SQL Server (DB_BitaSys) y validaciones de BitaSys."""
import json
import logging
import os
import re
from datetime import datetime
import pyodbc
from werkzeug.security import generate_password_hash
from flask import g

CARPETAS = ('usuarios', 'laboratorios', 'equipos', 'software', 'horarios', 'sesiones', 'bitacora')
ROLES = ('ALUMNO', 'DOCENTE', 'ADMINISTRADOR', 'SUPERADMINISTRADOR', 'OBSERVADOR')
# El ID numérico de cada rol NO se asume: se consulta en la tabla Rol por nombre (ver id_rol).
# Usuario de «Entrar como observador»: sin fila en Cuenta, así que no admite contraseña.
MATRICULA_INVITADO = os.getenv('BITASYS_OBSERVADOR_MATRICULA', '0000000000')
ESTADOS = ('Disponible', 'Ocupado', 'Mantenimiento', 'Fuera de servicio', 'Bloqueado', 'Reservado')
DIAS = ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo')


class DatosInvalidos(ValueError):
    pass


def _obtener_driver_sqlserver():
    drivers = [d for d in pyodbc.drivers() if 'SQL Server' in d]
    for preferido in ('ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server'):
        if preferido in drivers:
            return preferido
    if drivers:
        return drivers[-1]
    raise RuntimeError('No se encontró ningún driver ODBC de SQL Server instalado en Windows.')


def _cadena_conexion():
    personalizada = os.getenv('BITASYS_SQLSERVER_CONN')
    if personalizada:
        return personalizada
    driver = _obtener_driver_sqlserver()
    servidor = os.getenv('BITASYS_DB_SERVER', 'localhost')
    base_datos = os.getenv('BITASYS_DB_NAME', 'DB_BitaSys')
    usuario = os.getenv('BITASYS_DB_USER')
    if usuario:
        # Servidor remoto / Linux: autenticación SQL (Trusted_Connection solo funciona en Windows).
        extra = 'Encrypt=yes;' + ('TrustServerCertificate=yes;' if os.getenv('BITASYS_DB_TRUST_CERT') == '1' else '')
        clave_db = os.getenv('BITASYS_DB_PASSWORD', '').replace('}', '}}')  # escape ODBC
        acceso = f'UID={usuario};PWD={{{clave_db}}};'
    else:
        extra = 'Encrypt=yes;TrustServerCertificate=yes;' if '18' in driver else ''
        acceso = 'Trusted_Connection=yes;'
    return (
        f'DRIVER={{{driver}}};'
        f'SERVER={servidor};'
        f'DATABASE={base_datos};'
        f'{acceso}'
        f'{extra}'
    )


def conexion():
    if 'db' not in g:
        g.db = pyodbc.connect(_cadena_conexion(), autocommit=False, timeout=10)
    return g.db


def cerrar_conexion(exc=None):
    db = g.pop('db', None)
    if db is not None:
        try:
            if exc is not None:
                db.rollback()
        finally:
            db.close()


def _fila_a_dict(cursor, row):
    if row is None:
        return None
    columnas = [col[0] for col in cursor.description]
    return dict(zip(columnas, row))


def fila(sql, params=()):
    cur = conexion().cursor()
    cur.execute(sql, params)
    return _fila_a_dict(cur, cur.fetchone())


def filas(sql, params=()):
    cur = conexion().cursor()
    cur.execute(sql, params)
    columnas = [col[0] for col in cur.description]
    return [dict(zip(columnas, r)) for r in cur.fetchall()]


def auditar(accion, modulo, actor=None, detalles='', docente=None):
    cur = conexion().cursor()
    cur.execute(
        'INSERT INTO Auditoria (Matricula, Accion, Modulo, Detalles, Docente_Responsable) VALUES (?,?,?,?,?)',
        (actor, accion, modulo, str(detalles)[:1000], docente)
    )


def id_rol(cur, nombre):
    """ID_Rol real en la base de datos para un nombre de rol (los IDs cambian según el script Insert usado)."""
    cur.execute('SELECT ID_Rol FROM Rol WHERE Nom_Rol = ?', (nombre,))
    fila_rol = cur.fetchone()
    if fila_rol is None:
        raise RuntimeError(f'El rol {nombre} no existe en la tabla Rol. Ejecuta Insert_Bitasys.sql.')
    return fila_rol[0]


def clave_inicial():
    """Contraseña de las cuentas de ejemplo y de las altas hechas por un administrador.
    En producción es obligatorio definir BITASYS_ADMIN_PASSWORD (no hay valor por defecto)."""
    valor = os.getenv('BITASYS_ADMIN_PASSWORD')
    if os.getenv('BITASYS_ENV', 'desarrollo').lower() == 'produccion':
        if not valor or len(valor) < 12 or valor == 'Demo2026!':
            raise RuntimeError('En producción define BITASYS_ADMIN_PASSWORD (mínimo 12 caracteres, distinta de la demo).')
        return valor
    return valor or 'Demo2026!'


def inicializar():
    db = conexion()
    cur = db.cursor()
    cur.execute('SELECT TOP 1 1 FROM Rol')
    if cur.fetchone() is None:
        raise RuntimeError('La base de datos DB_BitaSys está vacía. Ejecuta primero Insert_BitaSys.sql en SSMS.')

    password = clave_inicial()
    for m in ['900001', '900002', '900003', '900004', '1234567890']:
        cur.execute('SELECT 1 FROM Usuario WHERE Matricula = ?', (m,))
        if cur.fetchone():
            cur.execute('SELECT 1 FROM Cuenta WHERE Matricula = ?', (m,))
            if not cur.fetchone():
                cur.execute(
                    'INSERT INTO Cuenta (Matricula, Password_Hash) VALUES (?, ?)',
                    (m, generate_password_hash(password))
                )
    # Invitado del modo observador: se crea si falta y SIEMPRE se fuerza a rol OBSERVADOR sin contraseña
    # (repara filas creadas con un ID de rol equivocado y evita que alguien le asigne una clave).
    rol_obs = id_rol(cur, 'OBSERVADOR')
    cur.execute('SELECT 1 FROM Usuario WHERE Matricula = ?', (MATRICULA_INVITADO,))
    if cur.fetchone() is None:
        datos = json.dumps({'matricula': MATRICULA_INVITADO, 'nombre': 'Modo', 'apellido': 'Invitado',
                            'apellidoPaterno': 'Invitado', 'apellidoMaterno': '', 'rol': 'OBSERVADOR',
                            'activo': True, 'area': '', 'carrera': '', 'cuatrimestre': '', 'grupo': '',
                            'correo': ''}, ensure_ascii=False)
        cur.execute('''INSERT INTO Usuario (Matricula, Nom_Usuario, Apellido_Paterno, Apellido_Materno,
                       ID_Rol, Activo, Datos) VALUES (?,?,?,?,?,1,?)''',
                    (MATRICULA_INVITADO, 'Modo', 'Invitado', '', rol_obs, datos))
    else:
        cur.execute('UPDATE Usuario SET ID_Rol = ?, Activo = 1 WHERE Matricula = ?', (rol_obs, MATRICULA_INVITADO))
    cur.execute('DELETE FROM Cuenta WHERE Matricula = ?', (MATRICULA_INVITADO,))
    db.commit()


def leer_coleccion(nombre):
    tablas = {
        'usuarios': ('Usuario', 'Matricula'),
        'laboratorios': ('Laboratorio', 'ID_Laboratorio'),
        'equipos': ('Equipo', 'ID_Equipo'),
        'software': ('Software', 'ID_Software'),
        'horarios': ('Horario', 'ID_Horario'),
        'sesiones': ('Sesion', 'ID_Sesion'),
        'bitacora': ('Registro', 'ID_Registro'),
    }
    if nombre == 'alumnos':
        return [u for u in leer_coleccion('usuarios') if u.get('rol') == 'ALUMNO']
    if nombre not in tablas:
        raise DatosInvalidos('Módulo desconocido.')
    tabla, clave = tablas[nombre]
    return [json.loads(r['Datos']) for r in filas(f'SELECT Datos FROM {tabla} ORDER BY {clave}')]


def texto(v, campo, maximo=100, requerido=True):
    if not isinstance(v, (str, int, float)):
        raise DatosInvalidos(f'El campo {campo} debe ser texto.')
    v = str(v).strip()
    if (requerido and not v) or len(v) > maximo:
        raise DatosInvalidos(f'El campo {campo} debe tener entre {1 if requerido else 0} y {maximo} caracteres.')
    return v


def hora(v):
    s = texto(v, 'hora', 5)
    if not re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d', s):
        raise DatosInvalidos('La hora debe tener el formato HH:MM.')
    return s


def fecha(v):
    s = texto(v, 'fecha', 10)
    try:
        if datetime.strptime(s, '%Y-%m-%d').strftime('%Y-%m-%d') != s:
            raise ValueError()
    except ValueError:
        raise DatosInvalidos('La fecha debe tener formato YYYY-MM-DD y ser válida.')
    return s


def llave(item, modulo):
    if modulo == 'usuarios':
        return texto(item.get('matricula', ''), 'matrícula', 20)
    v = item.get('id')
    if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0:
        return int(v * 1000) if v != int(v) else int(v)
    if isinstance(v, str) and v.isdigit():
        return int(v)
    if modulo == 'sesiones' and isinstance(v, str) and v.strip():
        return v.strip()[:90]
    raise DatosInvalidos(f'{modulo}: falta un identificador válido.')


def normalizar_item(modulo, obj, cur):
    if not isinstance(obj, dict):
        raise DatosInvalidos('Cada registro debe ser un objeto.')
    dato = dict(obj)
    clave = llave(dato, modulo)

    def idlab(nombre):
        n = texto(nombre, 'laboratorio', 100)
        cur.execute('SELECT ID_Laboratorio FROM Laboratorio WHERE Nom_Laboratorio = ?', (n,))
        row = cur.fetchone()
        if not row:
            raise DatosInvalidos('El laboratorio seleccionado no existe: ' + n)
        return row[0]

    def idestado(nombre):
        if nombre not in ESTADOS:
            raise DatosInvalidos('Estado inválido.')
        return ESTADOS.index(nombre) + 1

    extra = None
    if modulo == 'usuarios':
        if not re.fullmatch(r'\d{6,20}', clave):
            raise DatosInvalidos('La matrícula debe contener entre 6 y 20 dígitos.')
        nom = texto(dato.get('nombre', ''), 'nombre', 30)
        pat = texto(dato.get('apellido') or dato.get('apellidoPaterno') or '', 'apellido paterno', 20)
        mat = texto(dato.get('apellidoMaterno', ''), 'apellido materno', 20, False)
        telefono = texto(dato.get('telefono', ''), 'teléfono', 10, False)
        if telefono and not re.fullmatch(r'\d{10}', telefono):
            raise DatosInvalidos('Teléfono inválido: deben ser 10 dígitos.')
        correo = texto(dato.get('correo', ''), 'correo', 150, False)
        if correo and not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', correo):
            raise DatosInvalidos('Correo electrónico inválido.')
        rol = texto(dato.get('rol', 'ALUMNO'), 'rol', 30).upper()
        if rol == 'ADMIN':
            rol = 'ADMINISTRADOR'
        if rol not in ROLES:
            raise DatosInvalidos('Rol de usuario inválido.')
        ncu = texto(dato.get('cuatrimestre', ''), 'cuatrimestre', 3, False)
        idcu = int(ncu) if ncu.isdigit() and 1 <= int(ncu) <= 10 else None
        if ncu and idcu is None:
            raise DatosInvalidos('Cuatrimestre fuera del rango de 1 a 10.')
        carrera = texto(dato.get('carrera', ''), 'carrera', 150, False)
        cur.execute('SELECT ID_Carrera FROM Carrera WHERE Nom_Carrera = ?', (carrera,))
        row_ca = cur.fetchone()
        idca = row_ca[0] if row_ca else None
        dato.update(
            matricula=clave, nombre=nom, apellido=pat, apellidoPaterno=pat,
            apellidoMaterno=mat, telefono=telefono, correo=correo, rol=rol,
            activo=bool(dato.get('activo', True))
        )
        extra = (nom, pat, mat, telefono or None, correo or None, id_rol(cur, rol), idcu, idca,
                 texto(dato.get('grupo', ''), 'grupo', 10, False) or None, int(dato['activo']))
    elif modulo == 'laboratorios':
        nom = texto(dato.get('nombre', ''), 'nombre de laboratorio', 100)
        estado = dato.get('estado', 'Disponible')
        extra = (nom, idestado(estado))
    elif modulo == 'equipos':
        nom = texto(dato.get('nombre', ''), 'nombre de equipo', 100)
        extra = (nom, idlab(dato.get('laboratorio', '')), idestado(dato.get('estado', 'Disponible')))
    elif modulo == 'software':
        nom = texto(dato.get('nombre', ''), 'nombre de software', 100)
        if not isinstance(dato.get('laboratorios', []), list):
            raise DatosInvalidos('Laboratorios debe ser una lista.')
        for lab in dato.get('laboratorios', []):
            idlab(lab)
        extra = (nom,)
    elif modulo == 'horarios':
        a, b = hora(dato.get('inicio', '')), hora(dato.get('fin', ''))
        if a >= b:
            raise DatosInvalidos('La hora de fin debe ser posterior al inicio.')
        d = texto(dato.get('dia', ''), 'día de semana', 12)
        if d not in DIAS:
            raise DatosInvalidos('El día de la semana es inválido.')
        extra = (idlab(dato.get('laboratorio', '')), d, a, b, texto(dato.get('motivo', ''), 'motivo', 255))
    elif modulo == 'bitacora':
        lab = idlab(dato.get('laboratorio', ''))
        f = fecha(dato.get('fechaRaw') or datetime.now().strftime('%Y-%m-%d'))
        he = hora(dato.get('horaEntrada', ''))
        hs = dato.get('horaSalida')
        hs = hora(hs) if hs and hs != 'Aún dentro' else None
        mat = texto(dato.get('matricula', ''), 'matrícula', 20, False)
        if mat:
            cur.execute('SELECT 1 FROM Usuario WHERE Matricula = ?', (mat,))
            if not cur.fetchone():
                raise DatosInvalidos('La matrícula del registro no existe.')
        eq = dato.get('id_equipo') or None
        if eq:
            cur.execute('SELECT 1 FROM Equipo WHERE ID_Equipo = ?', (eq,))
            if not cur.fetchone():
                raise DatosInvalidos('Equipo inválido.')
        extra = (
            f + 'T' + he,
            f + 'T' + hs if hs else None,
            texto(dato.get('practica') or dato.get('proposito') or 'Práctica', 'propósito', 255),
            lab,
            mat or None,
            eq,
            texto(dato.get('incidencia', ''), 'incidencia', 255, False) or None
        )
    elif modulo == 'sesiones':
        mat = texto(dato.get('matricula') or dato.get('usuario_matricula') or '', 'matrícula', 20, False)
        extra = (mat or None,)
    return clave, dato, extra


def _upsert_registro(cur, modulo, k, campos, data):
    if modulo == 'usuarios':
        cur.execute('''UPDATE Usuario SET Nom_Usuario=?, Apellido_Paterno=?, Apellido_Materno=?,
                       Telefono=?, Correo=?, ID_Rol=?, ID_Cuatrimestre=?, ID_Carrera=?, Grupo=?, Activo=?, Datos=?
                       WHERE Matricula=?''', (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('''INSERT INTO Usuario (Matricula, Nom_Usuario, Apellido_Paterno, Apellido_Materno,
                           Telefono, Correo, ID_Rol, ID_Cuatrimestre, ID_Carrera, Grupo, Activo, Datos)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)''', (k, *campos, data))
    elif modulo == 'laboratorios':
        cur.execute('UPDATE Laboratorio SET Nom_Laboratorio=?, ID_Estado=?, Datos=? WHERE ID_Laboratorio=?',
                    (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('INSERT INTO Laboratorio (ID_Laboratorio, Nom_Laboratorio, ID_Estado, Datos) VALUES (?,?,?,?)',
                        (k, *campos, data))
    elif modulo == 'equipos':
        cur.execute('UPDATE Equipo SET Nom_Equipo=?, ID_Laboratorio=?, ID_Estado=?, Datos=? WHERE ID_Equipo=?',
                    (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('INSERT INTO Equipo (ID_Equipo, Nom_Equipo, ID_Laboratorio, ID_Estado, Datos) VALUES (?,?,?,?,?)',
                        (k, *campos, data))
    elif modulo == 'software':
        cur.execute('UPDATE Software SET Nom_Software=?, Datos=? WHERE ID_Software=?', (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('INSERT INTO Software (ID_Software, Nom_Software, Datos) VALUES (?,?,?)', (k, *campos, data))
    elif modulo == 'horarios':
        cur.execute('''UPDATE Horario SET ID_Laboratorio=?, Dia_Semana=?, Hora_Inicio=?, Hora_Fin=?, Proposito=?, Datos=?
                       WHERE ID_Horario=?''', (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('''INSERT INTO Horario (ID_Horario, ID_Laboratorio, Dia_Semana, Hora_Inicio, Hora_Fin, Proposito, ID_Estado, Datos)
                           VALUES (?,?,?,?,?,?,5,?)''', (k, *campos, data))
    elif modulo == 'sesiones':
        cur.execute('UPDATE Sesion SET Matricula=?, Datos=? WHERE ID_Sesion=?', (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('INSERT INTO Sesion (ID_Sesion, Matricula, Datos) VALUES (?,?,?)', (k, *campos, data))
    elif modulo == 'bitacora':
        cur.execute('''UPDATE Registro SET Hora_Inicio=?, Hora_Fin=?, Proposito=?, ID_Laboratorio=?, Matricula=?,
                       ID_Equipo=?, Incidencia=?, Datos=? WHERE ID_Registro=?''', (*campos, data, k))
        if cur.rowcount == 0:
            cur.execute('SET IDENTITY_INSERT Registro ON')
            cur.execute('''INSERT INTO Registro (ID_Registro, Hora_Inicio, Hora_Fin, Proposito, ID_Laboratorio,
                           Matricula, ID_Equipo, Incidencia, Datos) VALUES (?,?,?,?,?,?,?,?,?)''', (k, *campos, data))
            cur.execute('SET IDENTITY_INSERT Registro OFF')


def guardar_coleccion(modulo, items, actor):
    tablas = {
        'usuarios': ('Usuario', 'Matricula'),
        'laboratorios': ('Laboratorio', 'ID_Laboratorio'),
        'equipos': ('Equipo', 'ID_Equipo'),
        'software': ('Software', 'ID_Software'),
        'horarios': ('Horario', 'ID_Horario'),
        'sesiones': ('Sesion', 'ID_Sesion'),
        'bitacora': ('Registro', 'ID_Registro'),
    }
    if modulo not in tablas:
        raise DatosInvalidos('Módulo no modificable.')
    if not isinstance(items, list) or len(items) > 5000:
        raise DatosInvalidos('Se requiere una lista de máximo 5000 registros.')

    db = conexion()
    cur = db.cursor()
    try:
        registros = [normalizar_item(modulo, o, cur) for o in items]
        ids = [k for k, _, _ in registros]
        if len(ids) != len(set(ids)):
            raise DatosInvalidos('Hay identificadores duplicados.')
        if modulo == 'horarios':
            for i, (_, _, (lab, d, a, b, _)) in enumerate(registros):
                for _, _, (lab2, d2, a2, b2, _) in registros[i + 1:]:
                    if lab == lab2 and d == d2 and a < b2 and b > a2:
                        raise DatosInvalidos(f'Horarios superpuestos: {d} {a}-{b}.')

        tabla, pk = tablas[modulo]
        for k, obj, campos in registros:
            data = json.dumps(obj, ensure_ascii=False)
            _upsert_registro(cur, modulo, k, campos, data)

        if modulo == 'software':
            for k, obj, _ in registros:
                cur.execute('DELETE FROM Lab_Software WHERE ID_Software = ?', (k,))
                for lab in obj.get('laboratorios', []):
                    cur.execute('SELECT ID_Laboratorio FROM Laboratorio WHERE Nom_Laboratorio = ?', (lab,))
                    row = cur.fetchone()
                    cur.execute('INSERT INTO Lab_Software (ID_Laboratorio, ID_Software) VALUES (?, ?)', (row[0], k))

        if modulo == 'usuarios':
            temporal = clave_inicial()
            for k, _, _ in registros:
                if k == MATRICULA_INVITADO:
                    continue  # el invitado nunca tiene contraseña
                cur.execute('SELECT 1 FROM Cuenta WHERE Matricula = ?', (k,))
                if not cur.fetchone():
                    cur.execute('INSERT INTO Cuenta (Matricula, Password_Hash) VALUES (?, ?)',
                                (k, generate_password_hash(temporal)))

        cur.execute(f'SELECT {pk} FROM {tabla}')
        ya = [r[0] for r in cur.fetchall()]
        for k in ya:
            if k not in ids:
                if modulo == 'usuarios' and k == actor:
                    raise DatosInvalidos('No puedes eliminar tu propia cuenta.')
                cur.execute(f'DELETE FROM {tabla} WHERE {pk} = ?', (k,))

        auditar('ACTUALIZAR', modulo, actor, f'{len(items)} registros')
        db.commit()
        return leer_coleccion(modulo)
    except pyodbc.Error as exc:
        db.rollback()
        logging.getLogger('bitasys').exception('Error de base de datos al guardar %s', modulo)
        raise DatosInvalidos('No se pudo guardar: conflicto con datos existentes o relacionados.') from exc
    except Exception:
        db.rollback()
        raise