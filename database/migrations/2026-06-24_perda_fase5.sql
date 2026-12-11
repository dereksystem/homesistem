-- Fase 5: Perdas de dosagem. Idempotente.
-- 1) Inclui 'PERDA' na CHECK de movTipo (recria a constraint).
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Movimentacao_Tipo')
    ALTER TABLE dbo.Movimentacao DROP CONSTRAINT CK_Movimentacao_Tipo;
GO
ALTER TABLE dbo.Movimentacao ADD CONSTRAINT CK_Movimentacao_Tipo
    CHECK (movTipo IN ('ENTRADA','SAIDA','TRANSFERENCIA','BAIXA','AJUSTE','PERDA'));
GO

-- 2) Tabela Perda.
IF OBJECT_ID('dbo.Perda', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Perda (
        perId         INT IDENTITY(1,1) NOT NULL,
        perPacienteId INT               NOT NULL,
        perProdutoId  INT               NOT NULL,
        perQuantidade DECIMAL(18,3)     NOT NULL,
        perMotivo     NVARCHAR(300)     NULL,
        perData       DATE              NOT NULL CONSTRAINT DF_Perda_Data DEFAULT (CAST(SYSDATETIME() AS DATE)),
        perUsuarioId  INT               NULL,
        perCriadoEm   DATETIME2         NOT NULL CONSTRAINT DF_Perda_Criado DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_Perda PRIMARY KEY (perId),
        CONSTRAINT FK_Perda_Paciente FOREIGN KEY (perPacienteId) REFERENCES dbo.Paciente(pacId),
        CONSTRAINT FK_Perda_Produto  FOREIGN KEY (perProdutoId)  REFERENCES dbo.Produto(proId),
        CONSTRAINT FK_Perda_Usuario  FOREIGN KEY (perUsuarioId)  REFERENCES dbo.Usuario(usuId),
        CONSTRAINT CK_Perda_Qtde     CHECK (perQuantidade > 0)
    );
END
GO
