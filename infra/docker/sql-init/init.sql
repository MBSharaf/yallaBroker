-- Local Development Initialization Script (Optional helper for manual setup)
-- EF Core Migrations create all schemas, tables, indexes, and SQL Server RLS policies automatically.
IF DB_ID(N'RealEstateB2B') IS NULL
BEGIN
    CREATE DATABASE [RealEstateB2B];
END
GO
