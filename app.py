"""Punto de entrada del proyecto MVC BitaSys con Flask y SQL Server."""
import json
import os
import re
import secrets
import threading
import time
from pathlib import Path
import pyodbc
from flask import Flask, abort, g, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash
from modelos import bd

BASE = Path(__file__).resolve().parent
ADMIN = {'ADMINISTRADOR', 'SUPERADMINISTRADOR'}
# Hash ficticio: se compara siempre una contraseña aunque la matrícula no exista (evita enumerar cuentas por tiempo).
HASH_FALSO = generate_password_hash(secrets.token_hex(8))


class LimiteIntentos:
    """Límite sencillo en memoria: máx. `maximo` intentos por clave en `ventana` segundos."""
    def __init__(self, maximo, ventana):
        self.maximo, self.ventana, self.datos, self.candado = maximo, ventana, {}, threading.Lock()

    def _vigentes(self, clave):
        ahora = time.monotonic()
        lista = [t for t in self.datos.get(clave, []) if ahora - t < self.ventana]
        self.datos[clave] = lista
        return lista

    def bloqueado(self, clave):
        with self.candado:
            return len(self._vigentes(clave)) >= self.maximo

    def registrar(self, clave):
        with self.candado:
            self._vigentes(clave).append(time.monotonic())

    def limpiar(self, clave):
        with self.candado:
            self.datos.pop(clave, None)


def destino_seguro(valor):
    """Solo rutas internas: evita open redirect (//host, /\\host, esquemas, saltos de línea)."""
    if not valor or not valor.startswith('/') or valor.startswith('//') or '\\' in valor:
        return '/'
    if any(ord(c) < 32 for c in valor):
        return '/'
    return valor


def crear_app(test_config=None):
    app = Flask(__name__, template_folder='templates', static_folder='static')
    produccion = os.getenv('BITASYS_ENV', 'desarrollo').lower() == 'produccion'
    clave_secreta = os.getenv('BITASYS_SECRET_KEY')
    if produccion and (not clave_secreta or len(clave_secreta) < 32):
        raise RuntimeError('En producción define BITASYS_SECRET_KEY (mínimo 32 caracteres).')
    app.config.update(
        SECRET_KEY=clave_secreta or secrets.token_hex(32),
        MAX_CONTENT_LENGTH=2 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=produccion,
        PERMANENT_SESSION_LIFETIME=8 * 3600,
        PRODUCCION=produccion,
    )
    if test_config:
        app.config.update(test_config)
    intentos_login = LimiteIntentos(maximo=5, ventana=15 * 60)
    intentos_registro = LimiteIntentos(maximo=5, ventana=60 * 60)

    if produccion:
        # Detrás de un proxy inverso (Nginx/Render/etc.) para ver la IP y el esquema HTTPS reales.
        from werkzeug.middleware.proxy_fix import ProxyFix
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    @app.after_request
    def cabeceras_seguridad(resp):
        resp.headers.setdefault('X-Content-Type-Options', 'nosniff')
        resp.headers.setdefault('X-Frame-Options', 'DENY')
        resp.headers.setdefault('Referrer-Policy', 'same-origin')
        resp.headers.setdefault('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
        resp.headers.setdefault(
            'Content-Security-Policy',
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
            "script-src 'self' 'unsafe-inline'; "
            "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
        if produccion:
            resp.headers.setdefault('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
        if request.path.startswith(('/api/', '/login', '/registro')):
            resp.headers['Cache-Control'] = 'no-store'
        return resp
    app.teardown_appcontext(bd.cerrar_conexion)

    @app.before_request
    def exigir_https():
        # Tras ProxyFix, is_secure refleja X-Forwarded-Proto del proxy/hosting.
        if produccion and not request.is_secure and request.path != '/api/estado':
            return redirect(request.url.replace('http://', 'https://', 1), code=301)

    @app.before_request
    def identificar():
        g.usuario = None
        if request.endpoint == 'static':
            return
        matricula = session.get('matricula')
        if matricula:
            g.usuario = bd.fila(
                '''SELECT u.Matricula AS matricula, u.Nom_Usuario AS nombre, r.Nom_Rol AS rol
                   FROM Usuario u
                   JOIN Rol r ON r.ID_Rol = u.ID_Rol
                   WHERE u.Matricula = ? AND u.Activo = 1''',
                (matricula,)
            )
            if g.usuario is None:
                session.clear()
        if 'csrf' not in session:
            session['csrf'] = secrets.token_hex(24)
        if request.method in ('POST', 'PUT', 'PATCH', 'DELETE'):
            token = request.headers.get('X-CSRFToken') or request.form.get('csrf_token')
            if not secrets.compare_digest(str(token or ''), session['csrf']):
                if request.path.startswith('/api/'):
                    return jsonify(error='Solicitud rechazada: token CSRF inválido.'), 403
                abort(403, description='csrf')

    def catalogo_registro():
        return dict(
            areas=bd.filas('SELECT ID_Area AS id, Nom_Area AS nombre FROM Area ORDER BY Nom_Area'),
            carreras=bd.filas('SELECT ID_Carrera AS id, Nom_Carrera AS nombre, ID_Area AS area FROM Carrera ORDER BY Nom_Carrera'),
            cuatrimestres=list(range(1, 11)),
        )

    def pantalla_acceso(modo='entrar', error=None, exito=None, form=None, estado=200):
        if modo != 'registro':
            modo = 'entrar'
        datos = catalogo_registro() if modo == 'registro' else {}
        return render_template(
            'login.html', csrf=session['csrf'], error=error, exito=exito, modo=modo,
            form=form or {}, proximo=destino_seguro(request.values.get('next', '/')), **datos), estado

    def iniciar_sesion(matricula, accion):
        session.clear()
        session.permanent = True
        session['matricula'] = matricula
        session['csrf'] = secrets.token_hex(24)
        bd.auditar(accion, 'autenticacion', matricula)
        bd.conexion().commit()

    @app.route('/login', methods=['GET', 'POST'])
    def login():
        if g.usuario and request.method == 'GET':
            return redirect('/')
        if request.method == 'GET':
            return pantalla_acceso(request.args.get('modo', 'entrar'))
        matricula = request.form.get('matricula', '').strip()
        clave = request.form.get('password', '')
        ip = request.remote_addr or '?'
        llaves = (f'ip:{ip}', f'mat:{matricula}')
        if any(intentos_login.bloqueado(k) for k in llaves):
            return pantalla_acceso('entrar', error='Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.', estado=429)
        cuenta = bd.fila(
            '''SELECT c.Password_Hash AS password_hash, u.Activo AS activo
               FROM Cuenta c
               JOIN Usuario u ON u.Matricula = c.Matricula
               WHERE c.Matricula = ?''',
            (matricula,)
        )
        valido = check_password_hash(cuenta['password_hash'] if cuenta else HASH_FALSO, clave)
        if cuenta and cuenta['activo'] and valido:
            for k in llaves:
                intentos_login.limpiar(k)
            iniciar_sesion(matricula, 'INICIAR SESIÓN')
            return redirect(destino_seguro(request.form.get('next', '/')))
        for k in llaves:
            intentos_login.registrar(k)
        return pantalla_acceso('entrar', error='Matrícula o contraseña incorrecta, o usuario inactivo.', estado=401)

    @app.post('/registro')
    def registro():
        """Alta pública: SIEMPRE crea un ALUMNO. El rol nunca se toma del formulario."""
        f = {k: request.form.get(k, '').strip() for k in
             ('matricula', 'nombre', 'paterno', 'materno', 'telefono', 'correo', 'carrera', 'cuatrimestre', 'grupo')}
        clave, repetir = request.form.get('password', ''), request.form.get('password2', '')
        ip = request.remote_addr or '?'
        if intentos_registro.bloqueado(f'ip:{ip}'):
            return pantalla_acceso('registro', error='Demasiados registros desde esta red. Inténtalo más tarde.', form=f, estado=429)
        letras = r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' ]+"

        def invalido(msg):
            return pantalla_acceso('registro', error=msg, form=f, estado=400)

        if not re.fullmatch(r'\d{10}', f['matricula']):
            return invalido('La matrícula debe tener exactamente 10 dígitos.')
        if not f['nombre'] or len(f['nombre']) > 30 or not re.fullmatch(letras, f['nombre']):
            return invalido('El nombre es obligatorio (solo letras, máximo 30).')
        if not f['paterno'] or len(f['paterno']) > 20 or not re.fullmatch(letras, f['paterno']):
            return invalido('El apellido paterno es obligatorio (solo letras, máximo 20).')
        if f['materno'] and (len(f['materno']) > 20 or not re.fullmatch(letras, f['materno'])):
            return invalido('El apellido materno solo admite letras (máximo 20).')
        if f['telefono'] and not re.fullmatch(r'\d{10}', f['telefono']):
            return invalido('El teléfono debe tener 10 dígitos.')
        if f['correo'] and (len(f['correo']) > 150 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', f['correo'])):
            return invalido('El correo electrónico no es válido.')
        if not f['carrera'].isdigit() or not f['cuatrimestre'].isdigit() or not 1 <= int(f['cuatrimestre']) <= 10:
            return invalido('Selecciona tu carrera y tu cuatrimestre.')
        if not f['grupo'] or len(f['grupo']) > 10 or not re.fullmatch(r'[A-Za-z0-9 -]+', f['grupo']):
            return invalido('El grupo es obligatorio (letras y números, máximo 10).')
        if len(clave) < 8 or len(clave) > 128:
            return invalido('La contraseña debe tener entre 8 y 128 caracteres.')
        if clave == f['matricula']:
            return invalido('La contraseña no puede ser igual a tu matrícula.')
        if clave != repetir:
            return invalido('Las contraseñas no coinciden.')

        carrera = bd.fila(
            '''SELECT c.ID_Carrera AS id, c.Nom_Carrera AS carrera, a.Nom_Area AS area
               FROM Carrera c JOIN Area a ON a.ID_Area = c.ID_Area WHERE c.ID_Carrera = ?''',
            (int(f['carrera']),))
        if not carrera:
            return invalido('La carrera seleccionada no existe.')
        if bd.fila('SELECT 1 AS x FROM Usuario WHERE Matricula = ?', (f['matricula'],)):
            intentos_registro.registrar(f'ip:{ip}')
            return invalido('Esa matrícula ya está registrada. Si es tuya, inicia sesión o pide apoyo a un administrador.')

        grupo = f['grupo'].upper()
        datos = {
            'matricula': f['matricula'], 'nombre': f['nombre'], 'apellido': f['paterno'],
            'apellidoPaterno': f['paterno'], 'apellidoMaterno': f['materno'], 'telefono': f['telefono'],
            'correo': f['correo'], 'rol': 'ALUMNO', 'activo': True, 'area': carrera['area'],
            'carrera': carrera['carrera'], 'cuatrimestre': f['cuatrimestre'], 'grupo': grupo,
        }
        db = bd.conexion()
        cur = db.cursor()
        try:
            cur.execute(
                '''INSERT INTO Usuario (Matricula, Nom_Usuario, Apellido_Paterno, Apellido_Materno, Telefono, Correo,
                                       ID_Rol, ID_Cuatrimestre, ID_Carrera, Grupo, Activo, Datos)
                   VALUES (?,?,?,?,?,?,?,?,?,?,1,?)''',
                (f['matricula'], f['nombre'], f['paterno'], f['materno'], f['telefono'] or None, f['correo'] or None,
                 bd.id_rol(cur, 'ALUMNO'), int(f['cuatrimestre']), carrera['id'], grupo, json.dumps(datos, ensure_ascii=False)))
            cur.execute('INSERT INTO Cuenta (Matricula, Password_Hash) VALUES (?, ?)',
                        (f['matricula'], generate_password_hash(clave)))
            bd.auditar('REGISTRO', 'autenticacion', f['matricula'], 'Alta pública de alumno')
            db.commit()
        except pyodbc.IntegrityError:
            db.rollback()
            return invalido('Esa matrícula ya está registrada.')
        intentos_registro.registrar(f'ip:{ip}')
        iniciar_sesion(f['matricula'], 'INICIAR SESIÓN')
        return redirect('/')

    @app.post('/login/observador')
    def login_observador():
        """Acceso de solo consulta, sin contraseña. Solo vale si el invitado tiene rol OBSERVADOR en la BD."""
        usuario = bd.fila(
            '''SELECT u.Matricula AS matricula, r.Nom_Rol AS rol FROM Usuario u
               JOIN Rol r ON r.ID_Rol = u.ID_Rol WHERE u.Matricula = ? AND u.Activo = 1''', (bd.MATRICULA_INVITADO,))
        if not usuario or usuario['rol'] != 'OBSERVADOR':
            return pantalla_acceso('entrar', error='El acceso como observador no está disponible en este momento.', estado=503)
        iniciar_sesion(bd.MATRICULA_INVITADO, 'INICIAR SESIÓN (observador)')
        return redirect('/')

    @app.post('/logout')
    def logout():
        if g.usuario:
            bd.auditar('CERRAR SESIÓN', 'autenticacion', g.usuario['matricula'])
            bd.conexion().commit()
        session.clear()
        return redirect(url_for('login'))

    def proteger(roles=None):
        if not g.usuario:
            return redirect(url_for('login', next=request.path))
        if roles and g.usuario['rol'] not in roles:
            abort(403)
        return None

    @app.route('/')
    @app.route('/index.html')
    def index():
        res = proteger()
        return res if res is not None else render_template('index.html')

    pantallas = {
        'acceso-alumno.html', 'registro-alumno.html', 'registro-usuario.html',
        'usuarios.html', 'equipos.html', 'horarios.html', 'laboratorios.html',
        'software.html', 'sesiones.html', 'bitacora.html',
        'reservas.html', 'reportes.html'
    }
    solo_admin = {'registro-usuario.html', 'usuarios.html', 'equipos.html', 'software.html', 'reportes.html'}
    # Pantallas que el observador SÍ puede ver (solo lectura).
    solo_lectura_observador = {'equipos.html', 'software.html'}
    # Pantallas de captura (registrarse / acceso de alumno): el observador no entra.
    sin_observador = {'acceso-alumno.html', 'registro-alumno.html'}
    ALUMNO_Y_STAFF = {'ALUMNO', 'DOCENTE'} | ADMIN

    @app.route('/vistas/<nombre>')
    def pantalla(nombre):
        if nombre not in pantallas:
            abort(404)
        roles = ADMIN if nombre in solo_admin else None
        if nombre in solo_lectura_observador:
            roles = ADMIN | {'OBSERVADOR'}  # el observador solo consulta; la API bloquea cualquier escritura
        elif nombre in sin_observador:
            roles = ALUMNO_Y_STAFF
        res = proteger(roles)
        return res if res is not None else render_template(nombre)

    from controladores.api import api
    app.register_blueprint(api, url_prefix='/api')

    def ventana(titulo, mensaje, icono, estado, boton=('Volver al inicio', '/')):
        return render_template('aviso.html', titulo=titulo, mensaje=mensaje, icono=icono, boton=boton), estado

    @app.errorhandler(403)
    def prohibido(e):
        if request.path.startswith('/api/'):
            return jsonify(error=e.description), 403
        if e.description == 'csrf':
            return ventana('Sesión expirada', 'Tu sesión expiró o el formulario ya no es válido. Vuelve a iniciar sesión e inténtalo de nuevo.',
                           '⏱', 403, ('Ir a iniciar sesión', '/login'))
        rol = g.usuario['rol'] if getattr(g, 'usuario', None) else None
        detalle = f' Tu rol actual es {rol}.' if rol else ''
        return ventana('Acceso restringido', 'No tienes autorización para entrar a esta sección.' + detalle, '🔒', 403)

    @app.errorhandler(404)
    def no_encontrado(e):
        if request.path.startswith('/api/'):
            return jsonify(error='No encontrado.'), 404
        return ventana('Página no encontrada', 'La página que buscas no existe o cambió de lugar.', '🔎', 404)

    with app.app_context():
        bd.inicializar()
    return app


app = crear_app()
if __name__ == '__main__':
    app.run(host='127.0.0.1', port=int(os.getenv('BITASYS_PORT', '5000')), debug=False)