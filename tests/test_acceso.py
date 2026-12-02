"""Pruebas de acceso (login, registro, observador, permisos y HTTPS).
No necesitan SQL Server ni pyodbc: usan una base SQLite en memoria que imita las tablas de DB_BitaSys.
Ejecutar desde la raíz del proyecto:  python -m unittest discover -s tests -v
"""
import os
import re
import sqlite3
import sys
import types
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
try:
    import pyodbc  # noqa: F401
except Exception:  # sin driver ODBC instalado: se usa un sustituto solo para importar
    falso = types.ModuleType('pyodbc')
    falso.Error = type('Error', (Exception,), {})
    falso.IntegrityError = sqlite3.IntegrityError
    falso.drivers = lambda: []
    sys.modules['pyodbc'] = falso
import pyodbc  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402
from modelos import bd  # noqa: E402
import json  # noqa: E402

LEER_REAL = bd.leer_coleccion

pyodbc.IntegrityError = getattr(pyodbc, 'IntegrityError', sqlite3.IntegrityError)
bd.inicializar_real = bd.inicializar
bd.inicializar = lambda: None  # app.py inicializa al importarse; aquí lo hacemos a mano
import app as aplicacion  # noqa: E402

ROLES_ORDEN_A = ['ALUMNO', 'DOCENTE', 'ADMINISTRADOR', 'SUPERADMINISTRADOR', 'OBSERVADOR']      # Insert antiguo
ROLES_ORDEN_B = ['ALUMNO', 'ADMINISTRADOR', 'SUPERADMINISTRADOR', 'OBSERVADOR', 'DOCENTE']      # Insert «Revisado»


class Cur:
    def __init__(self, db): self.c = db.cursor()
    def execute(self, q, p=()):
        self.c.execute(re.sub(r'TOP \d+\s+', '', q.replace('SELECT TOP 1 1', 'SELECT 1')), p)
        return self
    def fetchone(self): return self.c.fetchone()
    def fetchall(self): return self.c.fetchall()
    @property
    def rowcount(self): return self.c.rowcount
    @property
    def description(self): return self.c.description


class BaseFalsa:
    """Crea la BD simulada y redirige bd.* hacia ella."""
    def preparar(self, roles):
        db = self.db = sqlite3.connect(':memory:', check_same_thread=False)
        db.executescript('''
        CREATE TABLE Rol(ID_Rol INT PRIMARY KEY, Nom_Rol TEXT);
        CREATE TABLE Area(ID_Area INT PRIMARY KEY, Nom_Area TEXT);
        CREATE TABLE Carrera(ID_Carrera INT PRIMARY KEY, Nom_Carrera TEXT, ID_Area INT);
        CREATE TABLE Usuario(Matricula TEXT PRIMARY KEY, Nom_Usuario, Apellido_Paterno, Apellido_Materno, Telefono, Correo,
            ID_Rol, ID_Cuatrimestre, ID_Carrera, Grupo, Activo, Datos);
        CREATE TABLE Cuenta(Matricula TEXT PRIMARY KEY, Password_Hash TEXT);
        CREATE TABLE Auditoria(Matricula, Accion, Modulo, Detalles, Docente_Responsable);
        CREATE TABLE Laboratorio(ID_Laboratorio INT, Nom_Laboratorio TEXT, ID_Estado INT, Datos TEXT);
        CREATE TABLE Equipo(ID_Equipo INT, Datos TEXT); CREATE TABLE Software(ID_Software INT, Datos TEXT);
        CREATE TABLE Horario(ID_Horario INT, Datos TEXT); CREATE TABLE Sesion(ID_Sesion TEXT, Datos TEXT);
        CREATE TABLE Registro(ID_Registro INT, Datos TEXT);
        CREATE TABLE Preferencia(Matricula TEXT PRIMARY KEY, Granularidad TEXT, Area TEXT);
        CREATE TABLE Reserva(ID_Reserva INTEGER PRIMARY KEY, Matricula, ID_Laboratorio, Fecha, Hora_Inicio, Hora_Fin, Proposito, Estado_Reserva, Creado_En);
        INSERT INTO Area VALUES (1,'Tecnologías de la Información');
        INSERT INTO Carrera VALUES (1,'Desarrollo de Software',1);
        INSERT INTO Laboratorio VALUES (1,'LAB-01',1,'{}');
        INSERT INTO Reserva VALUES (1,'240101',1,'2030-01-01','10:00','11:00','Práctica','CONFIRMADA','x');
        ''')
        self.id = {n: i + 1 for i, n in enumerate(roles)}
        for n, i in self.id.items():
            db.execute('INSERT INTO Rol VALUES (?,?)', (i, n))
        def usuario(m, nom, rol):
            datos = json.dumps({'matricula': m, 'nombre': nom, 'apellido': 'X', 'apellidoPaterno': 'X', 'apellidoMaterno': '',
                                'rol': rol, 'activo': True, 'area': '', 'carrera': '', 'cuatrimestre': '', 'grupo': '', 'correo': ''})
            db.execute("INSERT INTO Usuario VALUES (?,?,?,'',NULL,NULL,?,NULL,NULL,'',1,?)", (m, nom, 'X', self.id[rol], datos))
        usuario('900001', 'Super', 'SUPERADMINISTRADOR'); usuario('900002', 'Admin', 'ADMINISTRADOR')
        usuario('900004', 'Docente', 'DOCENTE')
        usuario('240101', 'Ana', 'ALUMNO')
        for m in ('900001', '900002', '900004'):
            db.execute('INSERT INTO Cuenta VALUES (?,?)', (m, generate_password_hash('Clave-Segura-2026!')))
        db.commit()

        class Con:
            def cursor(_): return Cur(db)
            def commit(_): db.commit()
            def rollback(_): db.rollback()
        def fila(q, p=()):
            c = db.execute(q, p); r = c.fetchone()
            return dict(zip([d[0] for d in c.description], r)) if r else None
        def filas(q, p=()):
            c = db.execute(re.sub(r'TOP \d+\s+', '', q), p)
            n = [d[0] for d in c.description]
            return [dict(zip(n, r)) for r in c.fetchall()]
        bd.conexion = lambda: Con()
        bd.fila, bd.filas = fila, filas
        bd.auditar = lambda a, m, actor=None, d='', doc=None: db.execute('INSERT INTO Auditoria VALUES (?,?,?,?,?)', (actor, a, m, d, doc))
        bd.leer_coleccion = lambda n: []  # las pruebas de administración usan LEER_REAL

    def cliente(self, **config):
        app = aplicacion.crear_app({'TESTING': True, **config})
        c = app.test_client(); c.get('/login')
        return c

    @staticmethod
    def csrf(c):
        with c.session_transaction() as s: return s['csrf']


class PruebasObservador(BaseFalsa, unittest.TestCase):
    def setUp(self):
        for orden in (ROLES_ORDEN_A, ROLES_ORDEN_B):
            pass
        self.preparar(ROLES_ORDEN_A)
        os.environ.pop('BITASYS_ENV', None)

    def entrar_observador(self):
        c = self.cliente()
        r = c.post('/login/observador', data={'csrf_token': self.csrf(c)})
        return c, r

    def test_invitado_se_repara_aunque_tenga_rol_equivocado(self):
        # Insert antiguo: ID 4 = SUPERADMINISTRADOR. Un invitado creado con ID 4 sería superadmin.
        self.db.execute("INSERT INTO Usuario VALUES ('0000000000','Modo','Invitado','',NULL,NULL,4,NULL,NULL,'',1,'{}')")
        self.db.commit()
        bd.inicializar_real()
        rol = bd.fila('SELECT r.Nom_Rol n FROM Usuario u JOIN Rol r ON r.ID_Rol=u.ID_Rol WHERE u.Matricula=?', ('0000000000',))['n']
        self.assertEqual(rol, 'OBSERVADOR')
        self.assertIsNone(bd.fila('SELECT 1 x FROM Cuenta WHERE Matricula=?', ('0000000000',)))

    def test_invitado_correcto_con_cualquier_orden_de_roles(self):
        for orden in (ROLES_ORDEN_A, ROLES_ORDEN_B):
            self.preparar(orden)
            bd.inicializar_real()
            rol = bd.fila('SELECT r.Nom_Rol n FROM Usuario u JOIN Rol r ON r.ID_Rol=u.ID_Rol WHERE u.Matricula=?', ('0000000000',))['n']
            self.assertEqual(rol, 'OBSERVADOR', orden)

    def test_no_entra_si_el_invitado_no_es_observador(self):
        bd.inicializar_real()
        self.db.execute('UPDATE Usuario SET ID_Rol=? WHERE Matricula=?', (self.id['SUPERADMINISTRADOR'], '0000000000'))
        c, r = self.entrar_observador()
        self.assertEqual(r.status_code, 503)

    def test_observador_consulta_todo_pero_no_escribe(self):
        bd.inicializar_real()
        c, r = self.entrar_observador()
        self.assertEqual(r.status_code, 302)
        for pagina in ('horarios', 'laboratorios', 'equipos', 'software', 'sesiones', 'reservas', 'bitacora'):
            self.assertEqual(c.get(f'/vistas/{pagina}.html').status_code, 200, pagina)
        for pagina in ('usuarios', 'registro-usuario', 'reportes', 'acceso-alumno', 'registro-alumno'):
            self.assertEqual(c.get(f'/vistas/{pagina}.html').status_code, 403, pagina)
        self.assertEqual(c.get('/api/bootstrap').status_code, 200)
        self.assertEqual(c.get('/api/reservas').get_json()['reservas'][0]['matricula'], '240101')
        t = {'X-CSRFToken': self.csrf(c)}
        for modulo in ('usuarios', 'laboratorios', 'equipos', 'software', 'horarios', 'bitacora'):
            self.assertEqual(c.put(f'/api/colecciones/{modulo}', json={'items': []}, headers=t).status_code, 403, modulo)
        self.assertEqual(c.post('/api/reservas', json={}, headers=t).status_code, 403)
        self.assertEqual(c.post('/api/sesiones/entrada', json={}, headers=t).status_code, 403)
        self.assertEqual(c.post('/api/sesiones/salida', json={}, headers=t).status_code, 403)
        self.assertEqual(c.put('/api/preferencias', json={'granularidad': 'dia'}, headers=t).status_code, 403)
        self.assertEqual(c.get('/api/reportes').status_code, 403)
        self.assertEqual(c.get('/api/auditoria').status_code, 403)
        self.assertEqual(c.get('/api/autocompletar?nombre=ana').status_code, 403)

    def test_observador_sin_csrf_rechazado(self):
        c = self.cliente()
        self.assertEqual(c.post('/login/observador').status_code, 403)


class PruebasRegistroYLogin(BaseFalsa, unittest.TestCase):
    BASE = dict(matricula='2400000001', nombre='Lupita', paterno='Rodríguez', materno='Bárcenas', telefono='', correo='',
                carrera='1', cuatrimestre='5', grupo='gtid235', password='Clave2026!x', password2='Clave2026!x')

    def setUp(self):
        self.preparar(ROLES_ORDEN_B)  # con el orden «Revisado» el alumno debe seguir siendo ALUMNO
        os.environ.pop('BITASYS_ENV', None)

    def registrar(self, **cambio):
        c = self.cliente()
        return c, c.post('/registro', data={**self.BASE, **cambio, 'csrf_token': self.csrf(c)})

    def test_pagina_login_tiene_las_tres_opciones(self):
        c = self.cliente()
        html = c.get('/login').data
        # Todo visible en la misma pantalla: un solo botón de iniciar sesión + crear cuenta + observador
        self.assertEqual(html.count(b'type="submit" class="btn-principal"'), 1)
        self.assertIn(b'Crear cuenta', html)
        self.assertIn(b'Entrar como observador', html)
        self.assertNotIn(b'pestanas', html)
        self.assertIn(b'Desarrollo de Software', c.get('/login?modo=registro').data)

    def test_registro_crea_alumno_y_ignora_rol_del_formulario(self):
        c, r = self.registrar(rol='SUPERADMINISTRADOR')
        self.assertEqual(r.status_code, 302)
        rol = bd.fila('SELECT r.Nom_Rol n FROM Usuario u JOIN Rol r ON r.ID_Rol=u.ID_Rol WHERE u.Matricula=?', ('2400000001',))['n']
        self.assertEqual(rol, 'ALUMNO')
        self.assertTrue(bd.fila('SELECT Password_Hash h FROM Cuenta WHERE Matricula=?', ('2400000001',))['h'].startswith(('scrypt', 'pbkdf2')))
        self.assertEqual(c.get('/').status_code, 200)

    def test_registro_valida_datos(self):
        for cambio in ({'matricula': '123'}, {'nombre': '<script>'}, {'nombre': 'A' * 31}, {'password2': 'otra'},
                       {'password': 'abc', 'password2': 'abc'}, {'carrera': '99'}, {'cuatrimestre': '11'}, {'correo': 'x'}):
            _, r = self.registrar(matricula='2400000009', **{k: v for k, v in cambio.items() if k != 'matricula'}) if 'matricula' not in cambio else self.registrar(**cambio)
            self.assertEqual(r.status_code, 400, cambio)
        self.assertIsNone(bd.fila('SELECT 1 x FROM Usuario WHERE Matricula=?', ('2400000009',)))

    def test_no_se_puede_reclamar_matricula_existente(self):
        _, r = self.registrar(matricula='2401010000')
        self.db.execute("INSERT INTO Usuario VALUES ('2401010001','Ana','L','',NULL,NULL,1,5,1,'A',1,'{}')")
        _, r = self.registrar(matricula='2401010001')
        self.assertEqual(r.status_code, 400)
        self.assertIsNone(bd.fila('SELECT 1 x FROM Cuenta WHERE Matricula=?', ('2401010001',)))

    def test_registro_sin_csrf(self):
        self.assertEqual(self.cliente().post('/registro', data=self.BASE).status_code, 403)

    def test_login_y_redirecciones_seguras(self):
        for destino, esperado in (('/', '/'), ('//evil.com', '/'), ('/\\evil.com', '/'), ('/vistas/horarios.html', '/vistas/horarios.html')):
            c = self.cliente()
            r = c.post('/login', data={'csrf_token': self.csrf(c), 'matricula': '900004', 'password': 'Clave-Segura-2026!', 'next': destino})
            self.assertEqual((r.status_code, r.headers['Location']), (302, esperado), destino)

    def test_bloqueo_por_intentos(self):
        c = self.cliente()
        codigos = [c.post('/login', data={'csrf_token': self.csrf(c), 'matricula': '777777', 'password': 'x'}).status_code for _ in range(7)]
        self.assertEqual(codigos[:5], [401] * 5)
        self.assertEqual(codigos[5], 429)


class PruebasAlumno(BaseFalsa, unittest.TestCase):
    def setUp(self):
        self.preparar(ROLES_ORDEN_B)
        bd.leer_coleccion = LEER_REAL
        self.db.execute('INSERT INTO Cuenta VALUES (?,?)', ('240101', generate_password_hash('Clave-Segura-2026!')))
        self.db.commit()
        os.environ.pop('BITASYS_ENV', None)
        self.c = self.cliente()
        self.c.post('/login', data={'csrf_token': self.csrf(self.c), 'matricula': '240101', 'password': 'Clave-Segura-2026!'})

    def test_403_muestra_ventana_y_no_el_error_crudo(self):
        for pagina in ('usuarios', 'registro-usuario', 'equipos', 'reportes'):
            r = self.c.get(f'/vistas/{pagina}.html')
            self.assertEqual(r.status_code, 403, pagina)
            self.assertIn(b'Acceso restringido', r.data)
            self.assertIn(b'alertdialog', r.data)
            self.assertNotIn(b'<h1>403', r.data)

    def test_alumno_no_modifica_horarios_ni_bitacora_en_el_servidor(self):
        t = {'X-CSRFToken': self.csrf(self.c)}
        self.assertEqual(self.c.put('/api/colecciones/horarios', json={'items': []}, headers=t).status_code, 403)
        self.assertEqual(self.c.put('/api/colecciones/bitacora', json={'items': []}, headers=t).status_code, 403)

    def test_404_con_ventana(self):
        r = self.c.get('/no-existe')
        self.assertEqual(r.status_code, 404)
        self.assertIn(b'alertdialog', r.data)


class PruebasAdministracion(BaseFalsa, unittest.TestCase):
    def setUp(self):
        self.preparar(ROLES_ORDEN_B)
        bd.leer_coleccion = LEER_REAL
        os.environ.pop('BITASYS_ENV', None)

    def entrar(self, matricula):
        c = self.cliente()
        r = c.post('/login', data={'csrf_token': self.csrf(c), 'matricula': matricula, 'password': 'Clave-Segura-2026!'})
        self.assertEqual(r.status_code, 302)
        return c

    def nuevo(self, rol, matricula='9100000001'):
        return {'matricula': matricula, 'nombre': 'Nuevo', 'apellidoPaterno': 'Admin', 'apellidoMaterno': '', 'telefono': '', 'rol': rol,
                'activo': True, 'apellido': 'Admin'}

    def crear(self, quien, rol, matricula='9100000001'):
        c = self.entrar(quien)
        lista = c.get('/api/bootstrap').get_json()['colecciones']['usuarios']
        lista.append(self.nuevo(rol, matricula))
        return c.put('/api/colecciones/usuarios', json={'items': lista}, headers={'X-CSRFToken': self.csrf(c)})

    def rol_de(self, matricula):
        return bd.fila('SELECT r.Nom_Rol n FROM Usuario u JOIN Rol r ON r.ID_Rol=u.ID_Rol WHERE u.Matricula=?', (matricula,))['n']

    def test_superadmin_crea_administrador(self):
        r = self.crear('900001', 'ADMINISTRADOR')
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(self.rol_de('9100000001'), 'ADMINISTRADOR')

    def test_administrador_crea_administrador_pero_no_superadmin(self):
        self.assertEqual(self.crear('900002', 'ADMINISTRADOR').status_code, 200)
        self.assertEqual(self.crear('900002', 'SUPERADMINISTRADOR', '9100000002').status_code, 403)

    def test_alumno_y_docente_no_crean_usuarios(self):
        self.assertEqual(self.crear('900004', 'ADMINISTRADOR').status_code, 403)


class PruebasHTTPS(BaseFalsa, unittest.TestCase):
    def setUp(self):
        self.preparar(ROLES_ORDEN_A)
        os.environ.update(BITASYS_ENV='produccion', BITASYS_SECRET_KEY='k' * 40, BITASYS_ADMIN_PASSWORD='una-clave-larga-123')

    def tearDown(self):
        for k in ('BITASYS_ENV', 'BITASYS_SECRET_KEY', 'BITASYS_ADMIN_PASSWORD'):
            os.environ.pop(k, None)

    def test_produccion_redirige_http_a_https_y_pone_hsts(self):
        app = aplicacion.crear_app({'TESTING': True})
        c = app.test_client()
        r = c.get('/login')
        self.assertEqual(r.status_code, 301)
        self.assertTrue(r.headers['Location'].startswith('https://'))
        r = c.get('/login', headers={'X-Forwarded-Proto': 'https'})
        self.assertEqual(r.status_code, 200)
        self.assertIn('max-age', r.headers['Strict-Transport-Security'])
        self.assertIn('Secure', r.headers.get('Set-Cookie', ''))

    def test_produccion_exige_clave_secreta(self):
        os.environ.pop('BITASYS_SECRET_KEY')
        with self.assertRaises(RuntimeError):
            aplicacion.crear_app({'TESTING': True})


if __name__ == '__main__':
    unittest.main()
