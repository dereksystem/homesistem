-- Prescrição: campo de descrição. Idempotente.
IF COL_LENGTH('dbo.Receita', 'recDescricao') IS NULL
    ALTER TABLE dbo.Receita ADD recDescricao NVARCHAR(500) NULL;
GO
