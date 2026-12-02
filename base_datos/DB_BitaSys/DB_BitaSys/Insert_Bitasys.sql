USE DB_BitaSys;
GO

-- 1. Roles
INSERT INTO Rol (ID_Rol, Nom_Rol) VALUES
(1, N'ALUMNO'),
(2, N'ADMINISTRADOR'),
(3, N'SUPERADMINISTRADOR'),
(4, N'OBSERVADOR'),
(5, N'DOCENTE');

-- 2. Estados
INSERT INTO Estado (ID_Estado, Nom_Estado) VALUES
(1, N'Disponible'),
(2, N'Ocupado'),
(3, N'Mantenimiento'),
(4, N'Fuera de servicio'),
(5, N'Bloqueado'),
(6, N'Reservado');

-- 3. Cuatrimestres
INSERT INTO Cuatrimestre (ID_Cuatrimestre, Num_Cuatrimestre) VALUES
(1, N'1'),
(2, N'2'),
(3, N'3'),
(4, N'4'),
(5, N'5'),
(6, N'6'),
(7, N'7'),
(8, N'8'),
(9, N'9'),
(10, N'10');

-- 4. Áreas académicas
INSERT INTO Area (ID_Area, Nom_Area) VALUES
(1, N'Tecnologías de la Información'),
(2, N'Industrial'),
(3, N'Económico-Administrativa'),
(4, N'Administración');

-- 5. Carreras
INSERT INTO Carrera (ID_Carrera, Nom_Carrera, ID_Area) VALUES
(1, N'Desarrollo de Software', 1),
(2, N'Desarrollo de Software Multiplataforma', 1),
(3, N'Infraestructura de Redes Digitales', 1),
(4, N'Procesos Industriales', 2),
(5, N'Mantenimiento Industrial', 2),
(6, N'Administración', 3),
(7, N'Contaduría', 3);

-- 6. Laboratorios
INSERT INTO Laboratorio (ID_Laboratorio, Nom_Laboratorio, ID_Estado, Datos) VALUES
(1, N'LAB-01', 1, N'{"id": 1, "nombre": "LAB-01", "estado": "Disponible"}'),
(2, N'LAB-02', 1, N'{"id": 2, "nombre": "LAB-02", "estado": "Disponible"}'),
(3, N'LAB-SOFTWARE', 1, N'{"id": 3, "nombre": "LAB-SOFTWARE", "estado": "Disponible"}'),
(4, N'LAB-REDES', 1, N'{"id": 4, "nombre": "LAB-REDES", "estado": "Disponible"}'),
(5, N'LAB-ROBOTICA', 1, N'{"id": 5, "nombre": "LAB-ROBOTICA", "estado": "Disponible"}'),
(6, N'Laboratorio 1', 1, N'{"id": 6, "nombre": "Laboratorio 1", "estado": "Disponible"}'),
(7, N'Laboratorio 2', 1, N'{"id": 7, "nombre": "Laboratorio 2", "estado": "Disponible"}'),
(8, N'Laboratorio 3', 1, N'{"id": 8, "nombre": "Laboratorio 3", "estado": "Disponible"}'),
(9, N'Laboratorio de Redes', 1, N'{"id": 9, "nombre": "Laboratorio de Redes", "estado": "Disponible"}'),
(10, N'Laboratorio de Cómputo 1', 1, N'{"id": 10, "nombre": "Laboratorio de Cómputo 1", "estado": "Disponible"}'),
(11, N'Laboratorio de Cómputo 2', 1, N'{"id": 11, "nombre": "Laboratorio de Cómputo 2", "estado": "Disponible"}'),
(12, N'Laboratorio de Desarrollo de Software', 1, N'{"id": 12, "nombre": "Laboratorio de Desarrollo de Software", "estado": "Disponible"}');

-- 7. Usuarios por defecto
INSERT INTO Usuario (Matricula, Nom_Usuario, Apellido_Paterno, Apellido_Materno, ID_Rol, ID_Cuatrimestre, ID_Carrera, Grupo, Activo, Datos) VALUES
(N'1234567890', N'Juan', N'Pérez', N'López', 1, 5, 1, N'GDS0541', 1, N'{"matricula": "1234567890", "nombre": "Juan", "apellido": "Pérez", "apellidoPaterno": "Pérez", "apellidoMaterno": "López", "rol": "ALUMNO", "activo": true, "area": "Tecnologías de la Información", "carrera": "Desarrollo de Software", "cuatrimestre": "5", "grupo": "GDS0541", "correo": ""}'),
(N'0987654321', N'Alumno', N'Inactivo', N'', 1, NULL, NULL, N'', 0, N'{"matricula": "0987654321", "nombre": "Alumno", "apellido": "Inactivo", "apellidoPaterno": "Inactivo", "apellidoMaterno": "", "rol": "ALUMNO", "activo": false, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}'),
(N'240101', N'Ana', N'López', N'', 1, 5, 2, N'A', 1, N'{"matricula": "240101", "nombre": "Ana", "apellido": "López", "apellidoPaterno": "López", "apellidoMaterno": "", "rol": "ALUMNO", "activo": true, "area": "Tecnologías de la Información", "carrera": "Desarrollo de Software Multiplataforma", "cuatrimestre": "5", "grupo": "A", "correo": ""}'),
(N'240102', N'Luis', N'Hernández', N'', 1, 3, 3, N'B', 1, N'{"matricula": "240102", "nombre": "Luis", "apellido": "Hernández", "apellidoPaterno": "Hernández", "apellidoMaterno": "", "rol": "ALUMNO", "activo": true, "area": "Tecnologías de la Información", "carrera": "Infraestructura de Redes Digitales", "cuatrimestre": "3", "grupo": "B", "correo": ""}'),
(N'240103', N'María', N'García', N'', 1, 2, 4, N'A', 1, N'{"matricula": "240103", "nombre": "María", "apellido": "García", "apellidoPaterno": "García", "apellidoMaterno": "", "rol": "ALUMNO", "activo": true, "area": "Industrial", "carrera": "Procesos Industriales", "cuatrimestre": "2", "grupo": "A", "correo": ""}'),
(N'900001', N'Carlos', N'Ramírez', N'', 3, NULL, NULL, N'', 1, N'{"matricula": "900001", "nombre": "Carlos", "apellido": "Ramírez", "apellidoPaterno": "Ramírez", "apellidoMaterno": "", "rol": "SUPERADMINISTRADOR", "activo": true, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}'),
(N'900002', N'Laura', N'Sánchez', N'', 2, NULL, NULL, N'', 1, N'{"matricula": "900002", "nombre": "Laura", "apellido": "Sánchez", "apellidoPaterno": "Sánchez", "apellidoMaterno": "", "rol": "ADMINISTRADOR", "activo": true, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}'),
(N'900003', N'Roberto', N'Pérez', N'', 4, NULL, NULL, N'', 1, N'{"matricula": "900003", "nombre": "Roberto", "apellido": "Pérez", "apellidoPaterno": "Pérez", "apellidoMaterno": "", "rol": "OBSERVADOR", "activo": true, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}'),
(N'900004', N'Adriana', N'Torres', N'', 5, NULL, NULL, N'', 1, N'{"matricula": "900004", "nombre": "Adriana", "apellido": "Torres", "apellidoPaterno": "Torres", "apellidoMaterno": "", "rol": "DOCENTE", "activo": true, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}');

-- 7b. Invitado para «Entrar como observador» (rol 4 = OBSERVADOR, sin contraseña)
INSERT INTO Usuario (Matricula, Nom_Usuario, Apellido_Paterno, Apellido_Materno, ID_Rol, Activo, Datos) VALUES
(N'0000000000', N'Modo', N'Invitado', N'', 4, 1, N'{"matricula": "0000000000", "nombre": "Modo", "apellido": "Invitado", "apellidoPaterno": "Invitado", "apellidoMaterno": "", "rol": "OBSERVADOR", "activo": true, "area": "", "carrera": "", "cuatrimestre": "", "grupo": "", "correo": ""}');

-- 8. Equipos
INSERT INTO Equipo (ID_Equipo, Nom_Equipo, ID_Laboratorio, ID_Estado, Datos) VALUES
(1, N'Computadora 01', 6, 1, N'{"id": 1, "nombre": "Computadora 01", "laboratorio": "Laboratorio 1", "estado": "Disponible"}'),
(2, N'Computadora 02', 6, 1, N'{"id": 2, "nombre": "Computadora 02", "laboratorio": "Laboratorio 1", "estado": "Disponible"}'),
(3, N'Computadora 03', 6, 3, N'{"id": 3, "nombre": "Computadora 03", "laboratorio": "Laboratorio 1", "estado": "Mantenimiento"}'),
(4, N'Computadora 04', 7, 1, N'{"id": 4, "nombre": "Computadora 04", "laboratorio": "Laboratorio 2", "estado": "Disponible"}');

-- 9. Software y relación Laboratorio-Software
INSERT INTO Software (ID_Software, Nom_Software, Datos) VALUES
(1, N'Visual Studio Code', N'{"id": 1, "nombre": "Visual Studio Code", "laboratorios": ["Laboratorio de Cómputo 1", "Laboratorio de Desarrollo de Software"]}'),
(2, N'NetBeans', N'{"id": 2, "nombre": "NetBeans", "laboratorios": ["Laboratorio de Cómputo 1", "Laboratorio de Cómputo 2"]}'),
(3, N'Packet Tracer', N'{"id": 3, "nombre": "Packet Tracer", "laboratorios": ["Laboratorio de Redes"]}');

INSERT INTO Lab_Software (ID_Laboratorio, ID_Software) VALUES
(10, 1),
(12, 1),
(10, 2),
(11, 2),
(9, 3);

-- 10. Horarios iniciales
INSERT INTO Horario (ID_Horario, ID_Laboratorio, Dia_Semana, Hora_Inicio, Hora_Fin, Proposito, ID_Estado, Datos) VALUES
(1, 6, N'Lunes', N'08:00', N'10:00', N'Clase de informática', 5, N'{"id": 1, "laboratorio": "Laboratorio 1", "dia": "Lunes", "inicio": "08:00", "fin": "10:00", "motivo": "Clase de informática"}'),
(2, 6, N'Miércoles', N'10:00', N'12:00', N'Práctica de programación', 5, N'{"id": 2, "laboratorio": "Laboratorio 1", "dia": "Miércoles", "inicio": "10:00", "fin": "12:00", "motivo": "Práctica de programación"}');
GO

Select *
From Usuario
