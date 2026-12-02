-- Ejecutar en el servidor SQL de producción (como administrador). Cambia la contraseña.
-- La app NO debe conectarse como 'sa' ni como dueño de la base: solo con permisos mínimos.
USE master;
GO
CREATE LOGIN bitasys_app WITH PASSWORD = N'CAMBIA-ESTA-CLAVE-LARGA-Y-UNICA!';
GO
USE DB_BitaSys;
GO
CREATE USER bitasys_app FOR LOGIN bitasys_app;
ALTER ROLE db_datareader ADD MEMBER bitasys_app;
ALTER ROLE db_datawriter ADD MEMBER bitasys_app;
-- La bitácora se guarda con SET IDENTITY_INSERT, que exige ALTER sobre esa tabla:
GRANT ALTER ON OBJECT::dbo.Registro TO bitasys_app;
GO
-- En Azure SQL Database: CREATE LOGIN se ejecuta en master y CREATE USER dentro de DB_BitaSys (conexiones separadas).
