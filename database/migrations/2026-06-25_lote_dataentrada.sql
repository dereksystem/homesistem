-- Lote: data de entrada (registro do lote). Idempotente.
IF COL_LENGTH('dbo.Lote', 'lotCriadoEm') IS NULL
    ALTER TABLE dbo.Lote ADD lotCriadoEm DATETIME2 NOT NULL
        CONSTRAINT DF_Lote_Criado DEFAULT (SYSDATETIME());
GO
