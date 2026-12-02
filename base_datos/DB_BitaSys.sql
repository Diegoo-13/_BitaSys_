USE master
GO

DROP DATABASE IF EXISTS DB_BitaSys
GO

CREATE DATABASE DB_BitaSys
GO

USE DB_BitaSys
GO

-- =============================================
-- 1. TABLAS CATÁLOGO
-- =============================================
CREATE TABLE Rol (
    ID_Rol INT CONSTRAINT PK_Rol PRIMARY KEY,
    Nom_Rol NVARCHAR(50) NOT NULL CONSTRAINT UQ_Rol_Nom UNIQUE
);
GO

CREATE TABLE Cuatrimestre (
    ID_Cuatrimestre INT CONSTRAINT PK_Cuatrimestre PRIMARY KEY,
    Num_Cuatrimestre NVARCHAR(20) NOT NULL CONSTRAINT UQ_Cuatrimestre_Num UNIQUE
);
GO

CREATE TABLE Area (
    ID_Area INT CONSTRAINT PK_Area PRIMARY KEY,
    Nom_Area NVARCHAR(100) NOT NULL CONSTRAINT UQ_Area_Nom UNIQUE
);
GO

CREATE TABLE Carrera (
    ID_Carrera INT CONSTRAINT PK_Carrera PRIMARY KEY,
    Nom_Carrera NVARCHAR(150) NOT NULL CONSTRAINT UQ_Carrera_Nom UNIQUE,
    ID_Area INT NOT NULL CONSTRAINT FK_Carrera_Area FOREIGN KEY REFERENCES Area(ID_Area)
);
GO

CREATE TABLE Estado (
    ID_Estado INT CONSTRAINT PK_Estado PRIMARY KEY,
    Nom_Estado NVARCHAR(50) NOT NULL CONSTRAINT UQ_Estado_Nom UNIQUE
);
GO

-- =============================================
-- 2. TABLAS DE INFRAESTRUCTURA Y SOFTWARE
-- =============================================
CREATE TABLE Laboratorio (
    ID_Laboratorio BIGINT CONSTRAINT PK_Laboratorio PRIMARY KEY,
    Nom_Laboratorio NVARCHAR(100) NOT NULL CONSTRAINT UQ_Laboratorio_Nom UNIQUE,
    ID_Estado INT NULL CONSTRAINT FK_Laboratorio_Estado FOREIGN KEY REFERENCES Estado(ID_Estado),
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Laboratorio_Datos DEFAULT '{}'
);
GO

CREATE TABLE Software (
    ID_Software BIGINT CONSTRAINT PK_Software PRIMARY KEY,
    Nom_Software NVARCHAR(100) NOT NULL CONSTRAINT UQ_Software_Nom UNIQUE,
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Software_Datos DEFAULT '{}'
);
GO

CREATE TABLE Lab_Software (
    ID_Laboratorio BIGINT NOT NULL CONSTRAINT FK_LabSoftware_Laboratorio FOREIGN KEY REFERENCES Laboratorio(ID_Laboratorio) ON DELETE CASCADE,
    ID_Software BIGINT NOT NULL CONSTRAINT FK_LabSoftware_Software FOREIGN KEY REFERENCES Software(ID_Software) ON DELETE CASCADE,
    CONSTRAINT PK_Lab_Software PRIMARY KEY (ID_Laboratorio, ID_Software)
);
GO

CREATE TABLE Equipo (
    ID_Equipo BIGINT CONSTRAINT PK_Equipo PRIMARY KEY,
    Nom_Equipo NVARCHAR(100) NOT NULL,
    ID_Laboratorio BIGINT NOT NULL CONSTRAINT FK_Equipo_Laboratorio FOREIGN KEY REFERENCES Laboratorio(ID_Laboratorio),
    ID_Estado INT NOT NULL CONSTRAINT FK_Equipo_Estado FOREIGN KEY REFERENCES Estado(ID_Estado),
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Equipo_Datos DEFAULT '{}',
    CONSTRAINT UQ_Equipo_Laboratorio UNIQUE (Nom_Equipo, ID_Laboratorio)
);
GO

-- =============================================
-- 3. TABLAS DE USUARIOS Y ACCESO
-- =============================================
CREATE TABLE Usuario (
    Matricula NVARCHAR(20) CONSTRAINT PK_Usuario PRIMARY KEY,
    Nom_Usuario NVARCHAR(50) NOT NULL,
    Apellido_Paterno NVARCHAR(50) NOT NULL,
    Apellido_Materno NVARCHAR(50) NOT NULL CONSTRAINT DF_Usuario_ApMat DEFAULT '',
    Telefono NVARCHAR(20) NULL,
    Correo NVARCHAR(150) NULL,
    ID_Rol INT NOT NULL CONSTRAINT FK_Usuario_Rol FOREIGN KEY REFERENCES Rol(ID_Rol),
    ID_Cuatrimestre INT NULL CONSTRAINT FK_Usuario_Cuatrimestre FOREIGN KEY REFERENCES Cuatrimestre(ID_Cuatrimestre),
    ID_Carrera INT NULL CONSTRAINT FK_Usuario_Carrera FOREIGN KEY REFERENCES Carrera(ID_Carrera),
    Grupo NVARCHAR(20) NULL,
    Activo BIT NOT NULL CONSTRAINT DF_Usuario_Activo DEFAULT 1,
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Usuario_Datos DEFAULT '{}'
);
GO

CREATE TABLE Cuenta (
    Matricula NVARCHAR(20) CONSTRAINT PK_Cuenta PRIMARY KEY
        CONSTRAINT FK_Cuenta_Usuario FOREIGN KEY REFERENCES Usuario(Matricula) ON DELETE CASCADE,
    Password_Hash NVARCHAR(255) NOT NULL
);
GO

CREATE TABLE Preferencia (
    Matricula NVARCHAR(20) CONSTRAINT PK_Preferencia PRIMARY KEY
        CONSTRAINT FK_Preferencia_Usuario FOREIGN KEY REFERENCES Usuario(Matricula),
    Granularidad NVARCHAR(20) NOT NULL
        CONSTRAINT DF_Preferencia_Granularidad DEFAULT 'dia'
        CONSTRAINT CK_Preferencia_Granularidad CHECK (Granularidad IN ('dia','semana','mes')),
    Area NVARCHAR(100) NOT NULL CONSTRAINT DF_Preferencia_Area DEFAULT ''
);
GO

-- =============================================
-- 4. TABLAS TRANSACCIONALES (BITÁCORA, HORARIOS, RESERVAS)
-- =============================================
CREATE TABLE Registro (
    ID_Registro BIGINT IDENTITY(1,1) CONSTRAINT PK_Registro PRIMARY KEY,
    Hora_Inicio NVARCHAR(30) NOT NULL,
    Hora_Fin NVARCHAR(30) NULL,
    Proposito NVARCHAR(255) NULL,
    ID_Laboratorio BIGINT NOT NULL CONSTRAINT FK_Registro_Laboratorio FOREIGN KEY REFERENCES Laboratorio(ID_Laboratorio),
    Matricula NVARCHAR(20) NULL CONSTRAINT FK_Registro_Usuario FOREIGN KEY REFERENCES Usuario(Matricula),
    ID_Equipo BIGINT NULL CONSTRAINT FK_Registro_Equipo FOREIGN KEY REFERENCES Equipo(ID_Equipo),
    Incidencia NVARCHAR(255) NULL,
    Docente_Responsable NVARCHAR(20) NULL CONSTRAINT FK_Registro_Docente FOREIGN KEY REFERENCES Usuario(Matricula),
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Registro_Datos DEFAULT '{}'
);
GO

CREATE TABLE Horario (
    ID_Horario BIGINT CONSTRAINT PK_Horario PRIMARY KEY,
    ID_Laboratorio BIGINT NOT NULL CONSTRAINT FK_Horario_Laboratorio FOREIGN KEY REFERENCES Laboratorio(ID_Laboratorio),
    Dia_Semana NVARCHAR(20) NOT NULL,
    Hora_Inicio NVARCHAR(10) NOT NULL,
    Hora_Fin NVARCHAR(10) NOT NULL,
    Proposito NVARCHAR(255) NULL,
    ID_Estado INT NOT NULL CONSTRAINT FK_Horario_Estado FOREIGN KEY REFERENCES Estado(ID_Estado),
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Horario_Datos DEFAULT '{}'
);
GO

CREATE TABLE Sesion (
    ID_Sesion NVARCHAR(100) CONSTRAINT PK_Sesion PRIMARY KEY,
    Matricula NVARCHAR(20) NULL CONSTRAINT FK_Sesion_Usuario FOREIGN KEY REFERENCES Usuario(Matricula),
    Datos NVARCHAR(MAX) NOT NULL CONSTRAINT DF_Sesion_Datos DEFAULT '{}'
);
GO

CREATE TABLE Reserva (
    ID_Reserva INT IDENTITY(1,1) CONSTRAINT PK_Reserva PRIMARY KEY,
    Matricula NVARCHAR(20) NOT NULL CONSTRAINT FK_Reserva_Usuario FOREIGN KEY REFERENCES Usuario(Matricula),
    ID_Laboratorio BIGINT NOT NULL CONSTRAINT FK_Reserva_Laboratorio FOREIGN KEY REFERENCES Laboratorio(ID_Laboratorio),
    Fecha NVARCHAR(20) NOT NULL,
    Hora_Inicio NVARCHAR(10) NOT NULL,
    Hora_Fin NVARCHAR(10) NOT NULL,
    Proposito NVARCHAR(255) NOT NULL,
    Estado_Reserva NVARCHAR(30) NOT NULL CONSTRAINT DF_Reserva_Estado DEFAULT 'CONFIRMADA',
    Creado_En VARCHAR(30) NOT NULL CONSTRAINT DF_Reserva_CreadoEn DEFAULT CONVERT(VARCHAR(19), GETDATE(), 120)
);
GO

CREATE TABLE Auditoria (
    ID_Auditoria INT IDENTITY(1,1) CONSTRAINT PK_Auditoria PRIMARY KEY,
    Matricula NVARCHAR(20) NULL,
    Fecha_Hora VARCHAR(30) NOT NULL CONSTRAINT DF_Auditoria_FechaHora DEFAULT CONVERT(VARCHAR(19), GETDATE(), 120),
    Accion NVARCHAR(50) NOT NULL,
    Modulo NVARCHAR(50) NOT NULL,
    Detalles NVARCHAR(1000) NULL,
    Docente_Responsable NVARCHAR(20) NULL
);
GO

CREATE TABLE Notificacion (
    ID_Notificacion INT IDENTITY(1,1) CONSTRAINT PK_Notificacion PRIMARY KEY,
    Matricula NVARCHAR(20) NOT NULL CONSTRAINT FK_Notificacion_Usuario FOREIGN KEY REFERENCES Usuario(Matricula),
    Texto NVARCHAR(500) NOT NULL,
    Leida BIT NOT NULL CONSTRAINT DF_Notificacion_Leida DEFAULT 0,
    Creado_En VARCHAR(30) NOT NULL CONSTRAINT DF_Notificacion_CreadoEn DEFAULT CONVERT(VARCHAR(19), GETDATE(), 120)
);
GO