"""Controladores HTTP de Flask. Los permisos y datos se verifican en el servidor."""
import io
import json
from datetime import datetime, timedelta
from pathlib import Path
from flask import Blueprint, abort, current_app, g, jsonify, request, send_file, session
from modelos import bd
from modelos.bd import DatosInvalidos

api = Blueprint('api', __name__)
ADMIN = {'ADMINISTRADOR', 'SUPERADMINISTRADOR'}
EDITORES = ADMIN | {'DOCENTE'}
ACCESO = {'ALUMNO', 'DOCENTE', 'ADMINISTRADOR', 'SUPERADMINISTRADOR', 'OBSERVADOR'}


def aut():
    if g.usuario is None:
        abort(401, 'Inicia sesión.')
    return g.usuario


def exigir(roles):
    usuario = aut()
    if usuario['rol'] not in roles:
        abort(403, 'Permiso insuficiente.')
    return usuario


def registrar(accion, modulo, detalle=''):
    bd.auditar(accion, modulo, g.usuario['matricula'] if g.usuario else None, detalle)
    bd.conexion().commit()


@api.errorhandler(DatosInvalidos)
def datos_invalidos(e):
    return jsonify(error=str(e)), 400


@api.errorhandler(401)
@api.errorhandler(403)
def acceso_denegado(e):
    return jsonify(error=e.description), e.code


@api.get('/bootstrap')
def bootstrap():
    usuario = aut()
    colecciones = {x: bd.leer_coleccion(x) for x in bd.CARPETAS}
    if usuario['rol'] not in ADMIN:
        colecciones['usuarios'] = [
            {
                'matricula': u['matricula'],
                'nombre': u['nombre'],
                'apellido': u.get('apellido', ''),
                'rol': u.get('rol'),
                'activo': u.get('activo', True),
            }
            for u in colecciones['usuarios']
        ]
        if usuario['rol'] == 'OBSERVADOR':
            # El observador consulta todo, pero no se le entrega el padrón completo de usuarios.
            colecciones['usuarios'] = [u for u in colecciones['usuarios'] if u['matricula'] == usuario['matricula']]
        if usuario['rol'] == 'ALUMNO':
            colecciones['bitacora'] = [r for r in colecciones['bitacora'] if r.get('matricula') == usuario['matricula']]
            colecciones['sesiones'] = [r for r in colecciones['sesiones'] if r.get('matricula') == usuario['matricula']]
    preferencias = bd.fila(
        'SELECT Granularidad AS granularidad, Area AS area FROM Preferencia WHERE Matricula = ?',
        (usuario['matricula'],)
    )
    return jsonify(
        colecciones=colecciones,
        usuario=dict(usuario),
        csrf=session['csrf'],
        preferencias=dict(preferencias) if preferencias else {'granularidad': 'dia', 'area': ''},
        actualizado=datetime.now().isoformat(timespec='seconds')
    )


@api.put('/colecciones/<modulo>')
def guardar(modulo):
    roles = {
        'usuarios': ADMIN,
        'laboratorios': ADMIN,
        'equipos': ADMIN,
        'software': ADMIN,
        'horarios': EDITORES,
        'bitacora': EDITORES,
    }
    if modulo not in roles:
        raise DatosInvalidos('No se permite modificar este módulo.')
    usuario = exigir(roles[modulo])
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise DatosInvalidos('Se espera JSON.')
    items = data.get('items')
    if modulo == 'usuarios' and usuario['rol'] != 'SUPERADMINISTRADOR':
        anteriores = {str(x['matricula']): x for x in bd.leer_coleccion('usuarios')}
        propuestos = {str(x.get('matricula')): x for x in items or [] if isinstance(x, dict)}
        for matricula, anterior in anteriores.items():
            if anterior['rol'] == 'SUPERADMINISTRADOR' and propuestos.get(matricula) != anterior:
                return jsonify(error='Solo el Super Administrador puede modificar cuentas de ese rol.'), 403
        for matricula, item in propuestos.items():
            if item.get('rol') == 'SUPERADMINISTRADOR' and matricula not in anteriores:
                return jsonify(error='Solo el Super Administrador puede asignar ese rol.'), 403
    rows = bd.guardar_coleccion(modulo, items, usuario['matricula'])
    return jsonify(ok=True, items=rows)


@api.get('/horarios')
def horarios():
    aut()
    area = request.args.get('area', '').strip()
    rows = bd.leer_coleccion('horarios')
    if area:
        rows = [x for x in rows if x.get('area', '') == area]
    ultima = bd.fila("SELECT MAX(Fecha_Hora) AS fecha FROM Auditoria WHERE Modulo = 'horarios' AND Accion = 'ACTUALIZAR'")
    if g.usuario['rol'] != 'OBSERVADOR':
        registrar('CONSULTAR', 'horarios', f'area={area}')
    return jsonify(horarios=rows, ultima_actualizacion=ultima['fecha'] if ultima else None)


@api.get('/autocompletar')
def autocompletar():
    exigir(EDITORES)
    nombre = request.args.get('nombre', '').strip()
    if len(nombre) < 2:
        return jsonify(resultados=[])
    if len(nombre) > 60:
        raise DatosInvalidos('Consulta demasiado larga.')
    usuarios = bd.filas(
        '''SELECT TOP 10
               u.Matricula AS matricula,
               u.Nom_Usuario AS nombre,
               u.Apellido_Paterno AS apellido_paterno,
               u.Correo AS correo,
               u.Grupo AS grupo,
               a.Nom_Area AS area,
               c.Nom_Carrera AS carrera
           FROM Usuario u
           LEFT JOIN Carrera c ON c.ID_Carrera = u.ID_Carrera
           LEFT JOIN Area a ON a.ID_Area = c.ID_Area
           WHERE u.Activo = 1
             AND (u.Nom_Usuario LIKE ? OR u.Apellido_Paterno LIKE ?)''',
        (f'{nombre}%', f'{nombre}%')
    )
    registrar('CONSULTAR', 'autocompletado', f'{len(usuarios)} coincidencias')
    return jsonify(resultados=[dict(u) for u in usuarios])


@api.get('/auditoria')
def auditoria():
    exigir({'SUPERADMINISTRADOR'})
    rows = bd.filas(
        '''SELECT TOP 200
               ID_Auditoria AS id,
               Matricula AS matricula,
               Fecha_Hora AS fecha_hora,
               Accion AS accion,
               Modulo AS modulo,
               Detalles AS detalles,
               Docente_Responsable AS docente_responsable
           FROM Auditoria
           ORDER BY ID_Auditoria DESC'''
    )
    registrar('CONSULTAR', 'auditoria')
    return jsonify(eventos=[dict(r) for r in rows])


@api.get('/reservas')
def reservas():
    usuario = aut()
    if usuario['rol'] in ADMIN | {'DOCENTE', 'OBSERVADOR'}:
        rows = bd.filas(
            '''SELECT TOP 300
                   r.ID_Reserva AS id,
                   r.Matricula AS matricula,
                   r.ID_Laboratorio AS id_lab,
                   r.Fecha AS fecha,
                   r.Hora_Inicio AS hora_inicio,
                   r.Hora_Fin AS hora_fin,
                   r.Proposito AS proposito,
                   r.Estado_Reserva AS estado,
                   r.Creado_En AS creado_en,
                   l.Nom_Laboratorio AS nombre_lab
               FROM Reserva r
               JOIN Laboratorio l ON l.ID_Laboratorio = r.ID_Laboratorio
               ORDER BY r.Fecha DESC, r.Hora_Inicio'''
        )
    else:
        rows = bd.filas(
            '''SELECT TOP 100
                   r.ID_Reserva AS id,
                   r.Matricula AS matricula,
                   r.ID_Laboratorio AS id_lab,
                   r.Fecha AS fecha,
                   r.Hora_Inicio AS hora_inicio,
                   r.Hora_Fin AS hora_fin,
                   r.Proposito AS proposito,
                   r.Estado_Reserva AS estado,
                   r.Creado_En AS creado_en,
                   l.Nom_Laboratorio AS nombre_lab
               FROM Reserva r
               JOIN Laboratorio l ON l.ID_Laboratorio = r.ID_Laboratorio
               WHERE r.Matricula = ?
               ORDER BY r.Fecha DESC''',
            (usuario['matricula'],)
        )
    if usuario['rol'] != 'OBSERVADOR':  # el invitado no llena la auditoría con consultas
        registrar('CONSULTAR', 'reservas')
    return jsonify(reservas=[dict(r) for r in rows])


@api.post('/reservas')
def crear_reserva():
    usuario = exigir(ACCESO - {'OBSERVADOR'})
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        raise DatosInvalidos('Datos incompletos.')
    fecha = bd.fecha(datos.get('fecha', ''))
    inicio, fin = bd.hora(datos.get('inicio', '')), bd.hora(datos.get('fin', ''))
    motivo = bd.texto(datos.get('motivo', ''), 'motivo', 255)
    if inicio >= fin:
        raise DatosInvalidos('La hora de inicio debe ser menor que la de fin.')
    if fecha < datetime.now().date().isoformat():
        raise DatosInvalidos('No es posible reservar fechas anteriores.')
    laboratorio = bd.texto(datos.get('laboratorio', ''), 'laboratorio', 100)

    db = bd.conexion()
    cur = db.cursor()
    cur.execute('SELECT ID_Laboratorio FROM Laboratorio WHERE Nom_Laboratorio = ?', (laboratorio,))
    lab = cur.fetchone()
    if not lab:
        raise DatosInvalidos('Laboratorio no encontrado.')
    idlab = lab[0]

    cur.execute(
        '''SELECT TOP 1 1 FROM Reserva WITH (UPDLOCK, HOLDLOCK)
           WHERE ID_Laboratorio = ? AND Fecha = ? AND Estado_Reserva = 'CONFIRMADA'
             AND Hora_Inicio < ? AND Hora_Fin > ?''',
        (idlab, fecha, fin, inicio)
    )
    conflicto = cur.fetchone()

    dia = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][
        datetime.strptime(fecha, '%Y-%m-%d').weekday()
    ]
    cur.execute(
        '''SELECT TOP 1 1 FROM Horario
           WHERE ID_Laboratorio = ? AND Dia_Semana = ?
             AND Hora_Inicio < ? AND Hora_Fin > ?''',
        (idlab, dia, fin, inicio)
    )
    bloqueo = cur.fetchone()

    if conflicto or bloqueo:
        db.rollback()
        return jsonify(error='Horario ocupado: reserva existente o clase programada.'), 409

    cur.execute(
        '''INSERT INTO Reserva (Matricula, ID_Laboratorio, Fecha, Hora_Inicio, Hora_Fin, Proposito)
           VALUES (?, ?, ?, ?, ?, ?)''',
        (usuario['matricula'], idlab, fecha, inicio, fin, motivo)
    )
    cur.execute('SELECT CAST(SCOPE_IDENTITY() AS INT)')
    reserva_id = cur.fetchone()[0]

    cur.execute(
        'INSERT INTO Notificacion (Matricula, Texto) VALUES (?, ?)',
        (usuario['matricula'], f'Reserva confirmada: {laboratorio} {fecha} de {inicio} a {fin}.')
    )
    bd.auditar('APARTAR', 'reservas', usuario['matricula'], str(reserva_id))
    db.commit()
    return jsonify(ok=True, id=reserva_id, mensaje='Reserva confirmada.'), 201


@api.post('/reservas/<int:id>/cancelar')
def cancelar_reserva(id):
    usuario = aut()
    fila = bd.fila('SELECT Matricula AS matricula, Estado_Reserva AS estado FROM Reserva WHERE ID_Reserva = ?', (id,))
    if not fila:
        abort(404)
    if fila['matricula'] != usuario['matricula'] and usuario['rol'] not in ADMIN:
        abort(403)
    bd.conexion().cursor().execute('UPDATE Reserva SET Estado_Reserva = ? WHERE ID_Reserva = ?', ('CANCELADA', id))
    registrar('CANCELAR', 'reservas', str(id))
    return jsonify(ok=True)


@api.get('/notificaciones')
def notificaciones():
    u = aut()
    rows = bd.filas(
        '''SELECT TOP 30
               ID_Notificacion AS id,
               Matricula AS matricula,
               Texto AS texto,
               Leida AS leida,
               Creado_En AS creado_en
           FROM Notificacion
           WHERE Matricula = ?
           ORDER BY ID_Notificacion DESC''',
        (u['matricula'],)
    )
    return jsonify(notificaciones=[dict(r) for r in rows])


@api.get('/preferencias')
def preferencias():
    u = aut()
    r = bd.fila('SELECT Granularidad AS granularidad, Area AS area FROM Preferencia WHERE Matricula = ?', (u['matricula'],))
    return jsonify(preferencias=dict(r) if r else {'granularidad': 'dia', 'area': ''})


@api.put('/preferencias')
def guardar_pref():
    u = exigir(ACCESO - {'OBSERVADOR'})
    data = request.get_json(silent=True) or {}
    gran = data.get('granularidad', 'dia')
    if gran not in {'dia', 'semana', 'mes'}:
        raise DatosInvalidos('Granularidad inválida.')
    area = bd.texto(data.get('area', ''), 'área académica', 100, False)
    cur = bd.conexion().cursor()
    cur.execute('UPDATE Preferencia SET Granularidad = ?, Area = ? WHERE Matricula = ?', (gran, area, u['matricula']))
    if cur.rowcount == 0:
        cur.execute('INSERT INTO Preferencia (Matricula, Granularidad, Area) VALUES (?, ?, ?)', (u['matricula'], gran, area))
    registrar('ACTUALIZAR', 'preferencias', f'{gran}/{area}')
    return jsonify(ok=True)


@api.get('/reportes')
def reportes():
    exigir(ADMIN)
    rango = request.args.get('granularidad', 'dia')
    if rango not in {'dia', 'semana', 'mes'}:
        raise DatosInvalidos('Granularidad inválida.')
    fecha = bd.fecha(request.args.get('fecha') or datetime.now().date().isoformat())
    area = request.args.get('area', '').strip()
    dt = datetime.strptime(fecha, '%Y-%m-%d').date()
    if rango == 'dia':
        a, b = dt, dt + timedelta(days=1)
    elif rango == 'semana':
        a = dt - timedelta(days=dt.weekday())
        b = a + timedelta(days=7)
    else:
        a = dt.replace(day=1)
        b = a.replace(year=a.year + 1, month=1) if a.month == 12 else a.replace(month=a.month + 1)
    consulta = '''SELECT TOP 1000
                      r.ID_Registro AS id,
                      r.Hora_Inicio AS hora_inicio,
                      r.Hora_Fin AS hora_fin,
                      r.Proposito AS proposito,
                      l.Nom_Laboratorio AS laboratorio,
                      r.Matricula AS usuario_matricula,
                      u.Nom_Usuario AS nombre,
                      u.Apellido_Paterno AS apellido_paterno,
                      c.Nom_Carrera AS carrera,
                      ar.Nom_Area AS area
                  FROM Registro r
                  JOIN Laboratorio l ON l.ID_Laboratorio = r.ID_Laboratorio
                  LEFT JOIN Usuario u ON u.Matricula = r.Matricula
                  LEFT JOIN Carrera c ON u.ID_Carrera = c.ID_Carrera
                  LEFT JOIN Area ar ON ar.ID_Area = c.ID_Area
                  WHERE SUBSTRING(r.Hora_Inicio, 1, 10) >= ? AND SUBSTRING(r.Hora_Inicio, 1, 10) < ?'''
    params = [str(a), str(b)]
    if area:
        consulta += ' AND ar.Nom_Area = ?'
        params.append(area)
    lista = [dict(x) for x in bd.filas(consulta + ' ORDER BY r.Hora_Inicio', params)]
    registrar('CONSULTAR', 'reportes', f'{rango}, area {area}')
    return jsonify(registros=lista, fecha_inicial=str(a), fecha_final_exclusiva=str(b))


@api.get('/reportes/pdf')
def pdf():
    exigir({'SUPERADMINISTRADOR'})
    try:
        from reportlab.pdfgen import canvas
    except ImportError:
        return jsonify(error='Instala reportlab con pip install -r requirements.txt'), 503
    salida = io.BytesIO()
    c = canvas.Canvas(salida, pagesize=(595, 842))
    img = Path(current_app.root_path) / 'static/img/encabezado-utng.png'
    if img.exists():
        c.drawImage(str(img), 35, 718, width=525, height=88, mask='auto')
    c.setFont('Helvetica-Bold', 15)
    c.drawString(45, 681, 'BitaSys - Reporte institucional editable')
    c.setFont('Helvetica', 10)
    c.drawString(45, 650, 'Los campos pueden modificarse con Adobe Acrobat Reader.')
    campos = [
        ('fecha', 'Fecha de reporte', 620),
        ('laboratorio', 'Laboratorio', 570),
        ('responsable', 'Responsable', 520),
        ('proposito', 'Propósito', 470),
        ('observaciones', 'Observaciones', 420),
    ]
    for nombre, etiqueta, y in campos:
        c.drawString(45, y + 25, etiqueta + ':')
        c.acroForm.textfield(
            name=nombre, tooltip=etiqueta, x=45, y=y - 2,
            width=500, height=24, borderWidth=1, forceBorder=True, value=''
        )
    c.save()
    salida.seek(0)
    registrar('DESCARGAR', 'reporte PDF editable')
    return send_file(salida, mimetype='application/pdf', as_attachment=True, download_name='reporte_editable_bitasys.pdf')


@api.post('/sesiones/entrada')
def entrada():
    usuario = exigir(ACCESO - {'OBSERVADOR'})
    datos = request.get_json(silent=True) or {}
    laboratorio = bd.texto(datos.get('laboratorio', ''), 'laboratorio', 100)
    proposito = bd.texto(datos.get('proposito', ''), 'propósito', 255)
    try:
        eid = int(datos.get('id_equipo'))
    except (TypeError, ValueError):
        raise DatosInvalidos('Selecciona un equipo válido.')

    db = bd.conexion()
    cur = db.cursor()
    cur.execute(
        '''SELECT e.ID_Equipo, e.Nom_Equipo, l.ID_Laboratorio, l.Nom_Laboratorio
           FROM Equipo e
           JOIN Laboratorio l ON l.ID_Laboratorio = e.ID_Laboratorio
           WHERE e.ID_Equipo = ? AND l.Nom_Laboratorio = ?''',
        (eid, laboratorio)
    )
    equipo = cur.fetchone()
    if not equipo:
        raise DatosInvalidos('El equipo no pertenece al laboratorio.')
    eq_id, eq_nombre, lab_id, _ = equipo

    ahora = datetime.now()
    dia = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][ahora.weekday()]
    fh = ahora.strftime('%Y-%m-%dT%H:%M')

    cur.execute('SELECT 1 FROM Sesion WITH (UPDLOCK, HOLDLOCK) WHERE ID_Sesion = ?', (usuario['matricula'],))
    if cur.fetchone():
        db.rollback()
        return jsonify(error='Primero registra tu salida de la sesión activa.'), 409

    sesiones = bd.leer_coleccion('sesiones')
    if any(int(s.get('equipoId', -1)) == eid for s in sesiones):
        db.rollback()
        return jsonify(error='El equipo seleccionado ya está ocupado.'), 409

    cur.execute(
        '''SELECT 1 FROM Horario
           WHERE ID_Laboratorio = ? AND Dia_Semana = ?
             AND Hora_Inicio <= ? AND Hora_Fin > ?''',
        (lab_id, dia, ahora.strftime('%H:%M'), ahora.strftime('%H:%M'))
    )
    if cur.fetchone():
        db.rollback()
        return jsonify(error='El laboratorio está bloqueado por un horario escolar.'), 409

    cur.execute(
        '''SELECT 1 FROM Reserva
           WHERE ID_Laboratorio = ? AND Fecha = ? AND Estado_Reserva = 'CONFIRMADA'
             AND Hora_Inicio <= ? AND Hora_Fin > ?''',
        (lab_id, ahora.date().isoformat(), ahora.strftime('%H:%M'), ahora.strftime('%H:%M'))
    )
    if cur.fetchone():
        db.rollback()
        return jsonify(error='Laboratorio reservado en este horario.'), 409

    registro = {
        'fecha': ahora.strftime('%d/%m/%Y'),
        'fechaRaw': ahora.date().isoformat(),
        'nombre': usuario['nombre'],
        'matricula': usuario['matricula'],
        'laboratorio': laboratorio,
        'practica': proposito,
        'horaEntrada': ahora.strftime('%H:%M'),
        'horaSalida': 'Aún dentro',
        'equipo': eq_nombre,
    }
    cur.execute(
        '''INSERT INTO Registro (Hora_Inicio, Proposito, ID_Laboratorio, Matricula, ID_Equipo, Datos)
           VALUES (?, ?, ?, ?, ?, ?)''',
        (fh, proposito, lab_id, usuario['matricula'], eid, '{}')
    )
    cur.execute('SELECT CAST(SCOPE_IDENTITY() AS BIGINT)')
    reg_id = cur.fetchone()[0]
    registro['id'] = reg_id
    cur.execute('UPDATE Registro SET Datos = ? WHERE ID_Registro = ?', (json.dumps(registro, ensure_ascii=False), reg_id))

    sesion = {
        'matricula': usuario['matricula'],
        'equipoId': eid,
        'equipoNombre': eq_nombre,
        'laboratorio': laboratorio,
        'proposito': proposito,
        'horaEntrada': ahora.strftime('%H:%M'),
    }
    cur.execute(
        'INSERT INTO Sesion (ID_Sesion, Matricula, Datos) VALUES (?, ?, ?)',
        (usuario['matricula'], usuario['matricula'], json.dumps(sesion, ensure_ascii=False))
    )
    bd.auditar('ENTRADA', 'registros', usuario['matricula'], f'Equipo {eid}, registro {reg_id}')
    db.commit()
    return jsonify(ok=True, registro=registro), 201


@api.post('/sesiones/salida')
def salida():
    usuario = exigir(ACCESO - {'OBSERVADOR'})
    db = bd.conexion()
    cur = db.cursor()
    cur.execute('SELECT 1 FROM Sesion WITH (UPDLOCK, HOLDLOCK) WHERE ID_Sesion = ?', (usuario['matricula'],))
    if not cur.fetchone():
        db.rollback()
        return jsonify(error='No hay una sesión activa.'), 404

    cur.execute(
        '''SELECT TOP 1 ID_Registro, Hora_Inicio, Datos
           FROM Registro
           WHERE Matricula = ? AND Hora_Fin IS NULL
           ORDER BY ID_Registro DESC''',
        (usuario['matricula'],)
    )
    reg = cur.fetchone()
    ahora = datetime.now()
    if reg:
        reg_id, _, reg_datos = reg
        dato = json.loads(reg_datos)
        dato['horaSalida'] = ahora.strftime('%H:%M')
        cur.execute(
            'UPDATE Registro SET Hora_Fin = ?, Datos = ? WHERE ID_Registro = ?',
            (ahora.strftime('%Y-%m-%dT%H:%M'), json.dumps(dato, ensure_ascii=False), reg_id)
        )
    cur.execute('DELETE FROM Sesion WHERE ID_Sesion = ?', (usuario['matricula'],))
    bd.auditar('SALIDA', 'registros', usuario['matricula'])
    db.commit()
    return jsonify(ok=True)


@api.get('/estado')
def estado():
    bd.fila('SELECT 1 AS ok')
    return jsonify(estado='activo')