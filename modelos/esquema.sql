PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS roles (
 id_roles INTEGER PRIMARY KEY, nombreRol TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS cuatrimestre (
 id_cuatrimestre INTEGER PRIMARY KEY, numeroCuatri TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS area (
 id_area INTEGER PRIMARY KEY, nombreArea TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS carreras (
 id_carrera INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE,
 id_area INTEGER NOT NULL REFERENCES area(id_area));
CREATE TABLE IF NOT EXISTS estado (
 id_estado INTEGER PRIMARY KEY, estado TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS laboratorio (
 id_lab INTEGER PRIMARY KEY, nombre_lab TEXT NOT NULL UNIQUE,
 id_estado INTEGER REFERENCES estado(id_estado), datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS software (
 id_sft INTEGER PRIMARY KEY, nombreSft TEXT NOT NULL UNIQUE,
 datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS lab_sft (
 id_lab INTEGER NOT NULL REFERENCES laboratorio(id_lab) ON DELETE CASCADE,
 id_sft INTEGER NOT NULL REFERENCES software(id_sft) ON DELETE CASCADE,
 PRIMARY KEY (id_lab,id_sft));
CREATE TABLE IF NOT EXISTS usuarios (
 matricula TEXT PRIMARY KEY, nombre TEXT NOT NULL,
 apellido_paterno TEXT NOT NULL, apellido_materno TEXT NOT NULL DEFAULT '',
 telefono TEXT, correo TEXT, id_roles INTEGER NOT NULL REFERENCES roles(id_roles),
 id_cuatrimestre INTEGER REFERENCES cuatrimestre(id_cuatrimestre),
 id_carrera INTEGER REFERENCES carreras(id_carrera), grupo TEXT,
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS equipos (
 id_equipo INTEGER PRIMARY KEY, nombre_eqp TEXT NOT NULL,
 id_lab INTEGER NOT NULL REFERENCES laboratorio(id_lab),
 id_estado INTEGER NOT NULL REFERENCES estado(id_estado),
 datos TEXT NOT NULL DEFAULT '{}', UNIQUE(nombre_eqp,id_lab));
CREATE TABLE IF NOT EXISTS registros (
 id INTEGER PRIMARY KEY, hora_inicio TEXT NOT NULL, hora_fin TEXT,
 proposito TEXT, id_lab INTEGER NOT NULL REFERENCES laboratorio(id_lab),
 usuario_matricula TEXT REFERENCES usuarios(matricula),
 id_equipo INTEGER REFERENCES equipos(id_equipo),
 incidencia TEXT, docente_responsable TEXT REFERENCES usuarios(matricula),
 datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS horario (
 id_horario INTEGER PRIMARY KEY, id_lab INTEGER NOT NULL REFERENCES laboratorio(id_lab),
 dia_semana TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fin TEXT NOT NULL,
 proposito TEXT, id_estado INTEGER NOT NULL REFERENCES estado(id_estado),
 datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS sesiones (
 id TEXT PRIMARY KEY, usuario_matricula TEXT REFERENCES usuarios(matricula),
 datos TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS cuentas (
 matricula TEXT PRIMARY KEY REFERENCES usuarios(matricula) ON DELETE CASCADE,
 password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reservas (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 matricula TEXT NOT NULL REFERENCES usuarios(matricula),
 id_lab INTEGER NOT NULL REFERENCES laboratorio(id_lab),
 fecha TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fin TEXT NOT NULL,
 proposito TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'CONFIRMADA',
 creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS auditoria (
 id INTEGER PRIMARY KEY AUTOINCREMENT, matricula TEXT,
 fecha_hora TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 accion TEXT NOT NULL, modulo TEXT NOT NULL, detalles TEXT,
 docente_responsable TEXT);
CREATE TABLE IF NOT EXISTS preferencias (
 matricula TEXT PRIMARY KEY REFERENCES usuarios(matricula),
 granularidad TEXT NOT NULL DEFAULT 'dia' CHECK(granularidad IN ('dia','semana','mes')),
 area TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS notificaciones (
 id INTEGER PRIMARY KEY AUTOINCREMENT, matricula TEXT NOT NULL REFERENCES usuarios(matricula),
 texto TEXT NOT NULL, leida INTEGER NOT NULL DEFAULT 0,
 creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_reservas_fechas ON reservas(id_lab, fecha, hora_inicio, hora_fin);
CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON auditoria(fecha_hora);
CREATE INDEX IF NOT EXISTS idx_registros_matricula ON registros(usuario_matricula);
