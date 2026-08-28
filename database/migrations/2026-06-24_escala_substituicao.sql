-- Escala: substituição de enfermeiro no plantão (motivo + auditoria). Idempotente.
IF COL_LENGTH('dbo.Escala', 'escSubDeUsuarioId') IS NULL
    ALTER TABLE dbo.Escala ADD escSubDeUsuarioId INT NULL
        CONSTRAINT FK_Escala_SubDe FOREIGN KEY REFERENCES dbo.Usuario(usuId);
GO
IF COL_LENGTH('dbo.Escala', 'escSubMotivo') IS NULL
    ALTER TABLE dbo.Escala ADD escSubMotivo NVARCHAR(300) NULL;
GO
IF COL_LENGTH('dbo.Escala', 'escSubUsuarioId') IS NULL
    ALTER TABLE dbo.Escala ADD escSubUsuarioId INT NULL
        CONSTRAINT FK_Escala_SubPor FOREIGN KEY REFERENCES dbo.Usuario(usuId);
GO
IF COL_LENGTH('dbo.Escala', 'escSubEm') IS NULL
    ALTER TABLE dbo.Escala ADD escSubEm DATETIME2 NULL;
GO
