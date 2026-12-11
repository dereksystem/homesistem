-- Cadastro de Estoque/Produto (Fase 1): formas, princípios ativos e novos campos
-- do Produto. Idempotente.

-- Unidade / Fabricante: flag ativo.
IF COL_LENGTH('dbo.Unidade', 'uniAtivo') IS NULL
    ALTER TABLE dbo.Unidade ADD uniAtivo BIT NOT NULL CONSTRAINT DF_Unidade_Ativo DEFAULT (1);
GO
IF COL_LENGTH('dbo.Fabricante', 'fabAtivo') IS NULL
    ALTER TABLE dbo.Fabricante ADD fabAtivo BIT NOT NULL CONSTRAINT DF_Fabricante_Ativo DEFAULT (1);
GO

-- Forma farmacêutica.
IF OBJECT_ID('dbo.FormaFarmaceutica', 'U') IS NULL
    CREATE TABLE dbo.FormaFarmaceutica (
        ffaId INT IDENTITY(1,1) NOT NULL, ffaNome NVARCHAR(100) NOT NULL,
        ffaAtivo BIT NOT NULL CONSTRAINT DF_Forma_Ativo DEFAULT (1),
        CONSTRAINT PK_FormaFarmaceutica PRIMARY KEY (ffaId)
    );
GO
-- Seed de formas comuns (apenas se a tabela estiver vazia).
IF NOT EXISTS (SELECT 1 FROM dbo.FormaFarmaceutica)
    INSERT INTO dbo.FormaFarmaceutica (ffaNome) VALUES
        (N'Comprimido'), (N'Cápsula'), (N'Xarope'), (N'Solução injetável'),
        (N'Pomada'), (N'Gotas'), (N'Creme'), (N'Suspensão');
GO

-- Catálogo de princípios ativos.
IF OBJECT_ID('dbo.PrincipioAtivo', 'U') IS NULL
    CREATE TABLE dbo.PrincipioAtivo (
        priId INT IDENTITY(1,1) NOT NULL, priNome NVARCHAR(150) NOT NULL,
        priAtivo BIT NOT NULL CONSTRAINT DF_Principio_Ativo DEFAULT (1),
        CONSTRAINT PK_PrincipioAtivo PRIMARY KEY (priId)
    );
GO

-- Produto: novos campos clínicos/logísticos.
IF COL_LENGTH('dbo.Produto', 'proGrupoId') IS NULL
    ALTER TABLE dbo.Produto ADD proGrupoId INT NULL
        CONSTRAINT FK_Produto_Grupo FOREIGN KEY REFERENCES dbo.Grupo(gruId);
GO
IF COL_LENGTH('dbo.Produto', 'proFormaId') IS NULL
    ALTER TABLE dbo.Produto ADD proFormaId INT NULL
        CONSTRAINT FK_Produto_Forma FOREIGN KEY REFERENCES dbo.FormaFarmaceutica(ffaId);
GO
IF COL_LENGTH('dbo.Produto', 'proConcentracao') IS NULL
    ALTER TABLE dbo.Produto ADD proConcentracao NVARCHAR(60) NULL;
GO
IF COL_LENGTH('dbo.Produto', 'proUnidadeDosagemId') IS NULL
    ALTER TABLE dbo.Produto ADD proUnidadeDosagemId INT NULL
        CONSTRAINT FK_Produto_UniDosagem FOREIGN KEY REFERENCES dbo.Unidade(uniId);
GO
IF COL_LENGTH('dbo.Produto', 'proUnidadeEntradaId') IS NULL
    ALTER TABLE dbo.Produto ADD proUnidadeEntradaId INT NULL
        CONSTRAINT FK_Produto_UniEntrada FOREIGN KEY REFERENCES dbo.Unidade(uniId);
GO
IF COL_LENGTH('dbo.Produto', 'proUnidadeSaidaId') IS NULL
    ALTER TABLE dbo.Produto ADD proUnidadeSaidaId INT NULL
        CONSTRAINT FK_Produto_UniSaida FOREIGN KEY REFERENCES dbo.Unidade(uniId);
GO
IF COL_LENGTH('dbo.Produto', 'proFatorEntrada') IS NULL
    ALTER TABLE dbo.Produto ADD proFatorEntrada DECIMAL(18,3) NULL;
GO
IF COL_LENGTH('dbo.Produto', 'proArmazenamento') IS NULL
    ALTER TABLE dbo.Produto ADD proArmazenamento NVARCHAR(200) NULL;
GO
IF COL_LENGTH('dbo.Produto', 'proRefrigerado') IS NULL
    ALTER TABLE dbo.Produto ADD proRefrigerado BIT NOT NULL CONSTRAINT DF_Produto_Refrig DEFAULT (0);
GO

-- Vínculo M:N Produto <-> Princípio Ativo.
IF OBJECT_ID('dbo.ProdutoPrincipio', 'U') IS NULL
    CREATE TABLE dbo.ProdutoPrincipio (
        prpId INT IDENTITY(1,1) NOT NULL, prpProdutoId INT NOT NULL, prpPrincipioId INT NOT NULL,
        CONSTRAINT PK_ProdutoPrincipio PRIMARY KEY (prpId),
        CONSTRAINT FK_ProdPrin_Produto FOREIGN KEY (prpProdutoId) REFERENCES dbo.Produto(proId),
        CONSTRAINT FK_ProdPrin_Principio FOREIGN KEY (prpPrincipioId) REFERENCES dbo.PrincipioAtivo(priId),
        CONSTRAINT UQ_ProdutoPrincipio UNIQUE (prpProdutoId, prpPrincipioId)
    );
GO
