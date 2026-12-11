-- Kit periódico do paciente: gera requisição agendada a cada N dias. Idempotente.
IF OBJECT_ID('dbo.Kit', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Kit (
        kitId            INT IDENTITY(1,1) NOT NULL,
        kitPacienteId    INT               NOT NULL,
        kitNome          NVARCHAR(150)     NOT NULL,
        kitIntervaloDias INT               NOT NULL,
        kitProximaData   DATE              NOT NULL,
        kitUltimaGeracao DATE              NULL,
        kitAtivo         BIT               NOT NULL CONSTRAINT DF_Kit_Ativo DEFAULT (1),
        kitUsuarioId     INT               NULL,
        kitCriadoEm      DATETIME2         NOT NULL CONSTRAINT DF_Kit_Criado DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_Kit          PRIMARY KEY (kitId),
        CONSTRAINT FK_Kit_Paciente FOREIGN KEY (kitPacienteId) REFERENCES dbo.Paciente(pacId),
        CONSTRAINT FK_Kit_Usuario  FOREIGN KEY (kitUsuarioId)  REFERENCES dbo.Usuario(usuId),
        CONSTRAINT CK_Kit_Intervalo CHECK (kitIntervaloDias > 0)
    );
END
GO

IF OBJECT_ID('dbo.KitItem', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.KitItem (
        kiiId         INT IDENTITY(1,1) NOT NULL,
        kiiKitId      INT               NOT NULL,
        kiiProdutoId  INT               NOT NULL,
        kiiQuantidade DECIMAL(18,3)     NOT NULL,
        CONSTRAINT PK_KitItem         PRIMARY KEY (kiiId),
        CONSTRAINT FK_KitItem_Kit     FOREIGN KEY (kiiKitId)     REFERENCES dbo.Kit(kitId) ON DELETE CASCADE,
        CONSTRAINT FK_KitItem_Produto FOREIGN KEY (kiiProdutoId) REFERENCES dbo.Produto(proId),
        CONSTRAINT CK_KitItem_Qtde    CHECK (kiiQuantidade > 0)
    );
END
GO
