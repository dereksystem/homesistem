-- Fase 3: Prescrição (extensão de Receita/ReceitaItem). Idempotente.
IF COL_LENGTH('dbo.Receita', 'recUsuarioId') IS NULL
    ALTER TABLE dbo.Receita ADD recUsuarioId INT NULL
        CONSTRAINT FK_Receita_Usuario FOREIGN KEY REFERENCES dbo.Usuario(usuId);
GO
IF COL_LENGTH('dbo.Receita', 'recCriadoEm') IS NULL
    ALTER TABLE dbo.Receita ADD recCriadoEm DATETIME2 NOT NULL
        CONSTRAINT DF_Receita_Criado DEFAULT (SYSDATETIME());
GO
IF COL_LENGTH('dbo.ReceitaItem', 'rciUnidadeId') IS NULL
    ALTER TABLE dbo.ReceitaItem ADD rciUnidadeId INT NULL
        CONSTRAINT FK_ReceitaItem_Unidade FOREIGN KEY REFERENCES dbo.Unidade(uniId);
GO
IF COL_LENGTH('dbo.ReceitaItem', 'rciModoAdministracao') IS NULL
    ALTER TABLE dbo.ReceitaItem ADD rciModoAdministracao NVARCHAR(100) NULL;
GO
