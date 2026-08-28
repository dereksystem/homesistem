-- Escala: tipo de regime (12x36 | 24x48 | 24x72 | 24x24). Idempotente.
IF COL_LENGTH('dbo.Escala', 'escTipo') IS NULL
    ALTER TABLE dbo.Escala ADD escTipo VARCHAR(10) NULL;
GO
