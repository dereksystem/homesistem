/* =============================================================================
   HomeCare Manager — Schema do Banco de Dados (SQL Server)
   Fase 1 — Fundação de Dados
   Convenções: tabelas PascalCase, colunas camelCase com prefixo de 3 letras.
   Referência de modelagem: PLANO_FASE1.md
   ============================================================================= */

/* -----------------------------------------------------------------------------
   Banco de dados
   ----------------------------------------------------------------------------- */
IF DB_ID('HomeCare') IS NULL
    CREATE DATABASE HomeCare;
GO
USE HomeCare;
GO

/* -----------------------------------------------------------------------------
   Limpeza (ordem inversa de dependência) — facilita reexecução em desenvolvimento
   ----------------------------------------------------------------------------- */
IF OBJECT_ID('dbo.LogAtividade','U')     IS NOT NULL DROP TABLE dbo.LogAtividade;
IF OBJECT_ID('dbo.Alerta','U')           IS NOT NULL DROP TABLE dbo.Alerta;
IF OBJECT_ID('dbo.RequisicaoItem','U')   IS NOT NULL DROP TABLE dbo.RequisicaoItem;
IF OBJECT_ID('dbo.Requisicao','U')       IS NOT NULL DROP TABLE dbo.Requisicao;
IF OBJECT_ID('dbo.PedidoCompraItem','U') IS NOT NULL DROP TABLE dbo.PedidoCompraItem;
IF OBJECT_ID('dbo.PedidoCompra','U')     IS NOT NULL DROP TABLE dbo.PedidoCompra;
IF OBJECT_ID('dbo.Movimentacao','U')     IS NOT NULL DROP TABLE dbo.Movimentacao;
IF OBJECT_ID('dbo.EstoqueSaldo','U')     IS NOT NULL DROP TABLE dbo.EstoqueSaldo;
IF OBJECT_ID('dbo.Lote','U')             IS NOT NULL DROP TABLE dbo.Lote;
IF OBJECT_ID('dbo.ReceitaItem','U')      IS NOT NULL DROP TABLE dbo.ReceitaItem;
IF OBJECT_ID('dbo.Receita','U')          IS NOT NULL DROP TABLE dbo.Receita;
IF OBJECT_ID('dbo.PacienteTecnico','U')  IS NOT NULL DROP TABLE dbo.PacienteTecnico;
IF OBJECT_ID('dbo.Endereco','U')         IS NOT NULL DROP TABLE dbo.Endereco;
IF OBJECT_ID('dbo.Produto','U')          IS NOT NULL DROP TABLE dbo.Produto;
IF OBJECT_ID('dbo.Subgrupo','U')         IS NOT NULL DROP TABLE dbo.Subgrupo;
IF OBJECT_ID('dbo.Grupo','U')            IS NOT NULL DROP TABLE dbo.Grupo;
IF OBJECT_ID('dbo.Fabricante','U')       IS NOT NULL DROP TABLE dbo.Fabricante;
IF OBJECT_ID('dbo.Unidade','U')          IS NOT NULL DROP TABLE dbo.Unidade;
IF OBJECT_ID('dbo.Local','U')            IS NOT NULL DROP TABLE dbo.[Local];
IF OBJECT_ID('dbo.Paciente','U')         IS NOT NULL DROP TABLE dbo.Paciente;
IF OBJECT_ID('dbo.Usuario','U')          IS NOT NULL DROP TABLE dbo.Usuario;
IF OBJECT_ID('dbo.GrupoAcesso','U')      IS NOT NULL DROP TABLE dbo.GrupoAcesso;
IF OBJECT_ID('dbo.Fornecedor','U')       IS NOT NULL DROP TABLE dbo.Fornecedor;
GO

/* =============================================================================
   NÚCLEO / ACESSO
   ============================================================================= */

-- Grupo de acesso: módulos permitidos (CSV) para visibilidade de menu/funções.
CREATE TABLE dbo.GrupoAcesso (
    graId      INT IDENTITY(1,1) NOT NULL,
    graNome    NVARCHAR(100)     NOT NULL,
    graModulos NVARCHAR(500)     NULL,
    CONSTRAINT PK_GrupoAcesso PRIMARY KEY (graId)
);
GO

CREATE TABLE dbo.Usuario (
    usuId         INT IDENTITY(1,1) NOT NULL,
    usuNome       NVARCHAR(150)     NOT NULL,
    usuEmail      NVARCHAR(150)     NOT NULL,
    usuSenhaHash  NVARCHAR(255)     NOT NULL,
    usuPerfil     VARCHAR(20)       NOT NULL,
    usuGrupoId    INT               NULL,
    usuAtivo      BIT               NOT NULL CONSTRAINT DF_Usuario_Ativo DEFAULT (1),
    usuCriadoEm   DATETIME2(0)      NOT NULL CONSTRAINT DF_Usuario_CriadoEm DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_Usuario       PRIMARY KEY (usuId),
    CONSTRAINT UQ_Usuario_Email UNIQUE (usuEmail),
    CONSTRAINT FK_Usuario_Grupo FOREIGN KEY (usuGrupoId) REFERENCES dbo.GrupoAcesso(graId),
    CONSTRAINT CK_Usuario_Perfil CHECK (usuPerfil IN ('ADMINISTRADOR','FARMACEUTICO','ENFERMEIRO'))
);
GO

-- Log de auditoria: toda ação de escrita registrada por middleware.
CREATE TABLE dbo.LogAtividade (
    logId        INT IDENTITY(1,1) NOT NULL,
    logUsuarioId INT               NULL,
    logMetodo    VARCHAR(10)       NOT NULL,
    logCaminho   NVARCHAR(300)     NOT NULL,
    logStatus    INT               NULL,
    logDataHora  DATETIME2(0)      NOT NULL CONSTRAINT DF_Log_DataHora DEFAULT (SYSDATETIME()),
    CONSTRAINT PK_LogAtividade        PRIMARY KEY (logId),
    CONSTRAINT FK_LogAtividade_Usuario FOREIGN KEY (logUsuarioId) REFERENCES dbo.Usuario(usuId)
);
GO

/* =============================================================================
   CADASTROS BASE
   ============================================================================= */

CREATE TABLE dbo.Fornecedor (
    forId    INT IDENTITY(1,1) NOT NULL,
    forNome  NVARCHAR(150)     NOT NULL,
    forCnpj  VARCHAR(18)       NULL,
    forAtivo BIT               NOT NULL CONSTRAINT DF_Fornecedor_Ativo DEFAULT (1),
    CONSTRAINT PK_Fornecedor PRIMARY KEY (forId)
);
GO

CREATE TABLE dbo.Paciente (
    pacId            INT IDENTITY(1,1) NOT NULL,
    pacNome          NVARCHAR(150)     NOT NULL,
    pacDocumento     VARCHAR(20)       NULL,
    pacPeriodoInicio DATE              NULL,   -- período de atendimento/contrato
    pacPeriodoFim    DATE              NULL,
    pacAtivo         BIT               NOT NULL CONSTRAINT DF_Paciente_Ativo DEFAULT (1),
    CONSTRAINT PK_Paciente PRIMARY KEY (pacId)
);
GO

-- Almoxarifado: a Farmácia Central e cada Casa de Paciente são "Locais".
CREATE TABLE dbo.[Local] (
    locId        INT IDENTITY(1,1) NOT NULL,
    locNome      NVARCHAR(150)     NOT NULL,
    locTipo      VARCHAR(10)       NOT NULL,
    locPacienteId INT              NULL,   -- preenchido quando locTipo = 'SATELITE'
    locAtivo     BIT               NOT NULL CONSTRAINT DF_Local_Ativo DEFAULT (1),
    CONSTRAINT PK_Local          PRIMARY KEY (locId),
    CONSTRAINT FK_Local_Paciente FOREIGN KEY (locPacienteId) REFERENCES dbo.Paciente(pacId),
    CONSTRAINT CK_Local_Tipo     CHECK (locTipo IN ('CENTRAL','SATELITE')),
    -- Coerência: SATELITE exige paciente; CENTRAL não tem paciente.
    CONSTRAINT CK_Local_PacienteCoerente CHECK (
        (locTipo = 'SATELITE' AND locPacienteId IS NOT NULL) OR
        (locTipo = 'CENTRAL'  AND locPacienteId IS NULL)
    )
);
GO

-- Endereços do paciente: PRINCIPAL e ENTREGA (podem diferir).
CREATE TABLE dbo.Endereco (
    endId          INT IDENTITY(1,1) NOT NULL,
    endPacienteId  INT               NOT NULL,
    endTipo        VARCHAR(10)       NOT NULL,
    endLogradouro  NVARCHAR(200)     NOT NULL,
    endNumero      VARCHAR(20)       NULL,
    endComplemento NVARCHAR(100)     NULL,
    endBairro      NVARCHAR(100)     NULL,
    endCidade      NVARCHAR(100)     NULL,
    endUf          CHAR(2)           NULL,
    endCep         VARCHAR(9)        NULL,
    CONSTRAINT PK_Endereco          PRIMARY KEY (endId),
    CONSTRAINT FK_Endereco_Paciente FOREIGN KEY (endPacienteId) REFERENCES dbo.Paciente(pacId),
    CONSTRAINT CK_Endereco_Tipo     CHECK (endTipo IN ('PRINCIPAL','ENTREGA'))
);
GO

-- Vínculo M:N Paciente <-> Usuário (Enfermeiro/Cuidador = "Técnico").
-- Período = turno/horário em que o profissional fica na casa do paciente.
CREATE TABLE dbo.PacienteTecnico (
    ptcId           INT IDENTITY(1,1) NOT NULL,
    ptcPacienteId   INT               NOT NULL,
    ptcUsuarioId    INT               NOT NULL,
    ptcPeriodoInicio DATE             NULL,
    ptcPeriodoFim   DATE              NULL,
    ptcHorario      NVARCHAR(100)     NULL,   -- ex.: "Seg-Sex 08:00-17:00"
    CONSTRAINT PK_PacienteTecnico          PRIMARY KEY (ptcId),
    CONSTRAINT FK_PacienteTecnico_Paciente FOREIGN KEY (ptcPacienteId) REFERENCES dbo.Paciente(pacId),
    CONSTRAINT FK_PacienteTecnico_Usuario  FOREIGN KEY (ptcUsuarioId)  REFERENCES dbo.Usuario(usuId),
    CONSTRAINT UQ_PacienteTecnico          UNIQUE (ptcPacienteId, ptcUsuarioId)
);
GO

-- Receita: por período (início/fim) OU permanente (recPermanente = 1, datas NULL).
CREATE TABLE dbo.Receita (
    recId           INT IDENTITY(1,1) NOT NULL,
    recPacienteId   INT               NOT NULL,
    recData         DATE              NOT NULL CONSTRAINT DF_Receita_Data DEFAULT (CAST(SYSDATETIME() AS DATE)),
    recPermanente   BIT               NOT NULL CONSTRAINT DF_Receita_Permanente DEFAULT (0),
    recPeriodoInicio DATE             NULL,
    recPeriodoFim   DATE              NULL,
    recObservacao   NVARCHAR(500)     NULL,
    recAtivo        BIT               NOT NULL CONSTRAINT DF_Receita_Ativo DEFAULT (1),
    CONSTRAINT PK_Receita          PRIMARY KEY (recId),
    CONSTRAINT FK_Receita_Paciente FOREIGN KEY (recPacienteId) REFERENCES dbo.Paciente(pacId),
    -- Permanente não tem período; com período exige ao menos a data de início.
    CONSTRAINT CK_Receita_Periodo  CHECK (
        (recPermanente = 1 AND recPeriodoInicio IS NULL AND recPeriodoFim IS NULL) OR
        (recPermanente = 0 AND recPeriodoInicio IS NOT NULL)
    )
);
GO

-- (ReceitaItem é criada após Produto, mais abaixo, por depender de dbo.Produto.)

/* =============================================================================
   PRODUTOS E TABELAS DE APOIO
   ============================================================================= */

CREATE TABLE dbo.Unidade (
    uniId        INT IDENTITY(1,1) NOT NULL,
    uniSigla     VARCHAR(10)       NOT NULL,
    uniDescricao NVARCHAR(50)      NOT NULL,
    CONSTRAINT PK_Unidade       PRIMARY KEY (uniId),
    CONSTRAINT UQ_Unidade_Sigla UNIQUE (uniSigla)
);
GO

CREATE TABLE dbo.Fabricante (
    fabId   INT IDENTITY(1,1) NOT NULL,
    fabNome NVARCHAR(150)     NOT NULL,
    CONSTRAINT PK_Fabricante PRIMARY KEY (fabId)
);
GO

CREATE TABLE dbo.Grupo (
    gruId   INT IDENTITY(1,1) NOT NULL,
    gruNome NVARCHAR(100)     NOT NULL,
    CONSTRAINT PK_Grupo PRIMARY KEY (gruId)
);
GO

CREATE TABLE dbo.Subgrupo (
    sgrId      INT IDENTITY(1,1) NOT NULL,
    sgrGrupoId INT               NOT NULL,
    sgrNome    NVARCHAR(100)     NOT NULL,
    CONSTRAINT PK_Subgrupo       PRIMARY KEY (sgrId),
    CONSTRAINT FK_Subgrupo_Grupo FOREIGN KEY (sgrGrupoId) REFERENCES dbo.Grupo(gruId)
);
GO

CREATE TABLE dbo.Produto (
    proId         INT IDENTITY(1,1) NOT NULL,
    proNome       NVARCHAR(200)     NOT NULL,
    proEan        VARCHAR(14)       NULL,   -- código de barras EAN/GTIN (scanner)
    proUnidadeId  INT               NOT NULL,
    proFabricanteId INT             NULL,
    proSubgrupoId INT               NULL,
    proTipo       VARCHAR(12)       NOT NULL,
    proAtivo      BIT               NOT NULL CONSTRAINT DF_Produto_Ativo DEFAULT (1),
    CONSTRAINT PK_Produto            PRIMARY KEY (proId),
    CONSTRAINT FK_Produto_Unidade    FOREIGN KEY (proUnidadeId)    REFERENCES dbo.Unidade(uniId),
    CONSTRAINT FK_Produto_Fabricante FOREIGN KEY (proFabricanteId) REFERENCES dbo.Fabricante(fabId),
    CONSTRAINT FK_Produto_Subgrupo   FOREIGN KEY (proSubgrupoId)   REFERENCES dbo.Subgrupo(sgrId),
    CONSTRAINT CK_Produto_Tipo       CHECK (proTipo IN ('MEDICAMENTO','MATERIAL'))
);
GO
-- EAN único quando informado (permite múltiplos NULL).
CREATE UNIQUE INDEX UQ_Produto_Ean ON dbo.Produto(proEan) WHERE proEan IS NOT NULL;
GO

CREATE TABLE dbo.Lote (
    lotId          INT IDENTITY(1,1) NOT NULL,
    lotProdutoId   INT               NOT NULL,
    lotNumero      NVARCHAR(50)      NOT NULL,
    lotValidade    DATE              NOT NULL,
    lotFornecedorId INT              NULL,
    CONSTRAINT PK_Lote            PRIMARY KEY (lotId),
    CONSTRAINT FK_Lote_Produto    FOREIGN KEY (lotProdutoId)    REFERENCES dbo.Produto(proId),
    CONSTRAINT FK_Lote_Fornecedor FOREIGN KEY (lotFornecedorId) REFERENCES dbo.Fornecedor(forId),
    CONSTRAINT UQ_Lote_ProdutoNumero UNIQUE (lotProdutoId, lotNumero)
);
GO

-- Itens da receita (depende de Receita e Produto, já criados acima).
CREATE TABLE dbo.ReceitaItem (
    rciId         INT IDENTITY(1,1) NOT NULL,
    rciReceitaId  INT               NOT NULL,
    rciProdutoId  INT               NOT NULL,
    rciDose       NVARCHAR(100)     NULL,   -- ex.: "500 mg"
    rciFrequencia NVARCHAR(100)     NULL,   -- ex.: "8/8h"
    rciPeriodo    NVARCHAR(100)     NULL,   -- ex.: "por 7 dias"
    rciConsumoDiario DECIMAL(18,3)  NULL,   -- qtd/dia (base do estoque mínimo sugerido)
    rciOrientacoes NVARCHAR(300)    NULL,   -- orientações de administração
    CONSTRAINT PK_ReceitaItem         PRIMARY KEY (rciId),
    CONSTRAINT FK_ReceitaItem_Receita FOREIGN KEY (rciReceitaId) REFERENCES dbo.Receita(recId),
    CONSTRAINT FK_ReceitaItem_Produto FOREIGN KEY (rciProdutoId) REFERENCES dbo.Produto(proId)
);
GO

/* =============================================================================
   ESTOQUE E MOVIMENTAÇÃO
   ============================================================================= */

-- Saldo materializado por (Local, Lote): leitura rápida no dashboard e scanner.
CREATE TABLE dbo.EstoqueSaldo (
    estId         INT IDENTITY(1,1) NOT NULL,
    estLocalId    INT               NOT NULL,
    estLoteId     INT               NOT NULL,
    estQuantidade DECIMAL(18,3)     NOT NULL CONSTRAINT DF_EstoqueSaldo_Qtde DEFAULT (0),
    CONSTRAINT PK_EstoqueSaldo       PRIMARY KEY (estId),
    CONSTRAINT FK_EstoqueSaldo_Local FOREIGN KEY (estLocalId) REFERENCES dbo.[Local](locId),
    CONSTRAINT FK_EstoqueSaldo_Lote  FOREIGN KEY (estLoteId)  REFERENCES dbo.Lote(lotId),
    CONSTRAINT UQ_EstoqueSaldo       UNIQUE (estLocalId, estLoteId),
    CONSTRAINT CK_EstoqueSaldo_Qtde  CHECK (estQuantidade >= 0)
);
GO

-- Livro-razão imutável de toda movimentação (auditoria / rastreabilidade p/ recall).
CREATE TABLE dbo.Movimentacao (
    movId           INT IDENTITY(1,1) NOT NULL,
    movTipo         VARCHAR(15)       NOT NULL,
    movLoteId       INT               NOT NULL,
    movOrigemLocalId  INT             NULL,
    movDestinoLocalId INT             NULL,
    movQuantidade   DECIMAL(18,3)     NOT NULL,
    movUsuarioId    INT               NOT NULL,
    movDataHora     DATETIME2(0)      NOT NULL CONSTRAINT DF_Movimentacao_DataHora DEFAULT (SYSDATETIME()),
    movObs          NVARCHAR(500)     NULL,
    movRequisicaoId INT               NULL,   -- vincula a movimentação a uma Requisição (FK adicionada após Requisicao)
    CONSTRAINT PK_Movimentacao         PRIMARY KEY (movId),
    CONSTRAINT FK_Movimentacao_Lote    FOREIGN KEY (movLoteId)         REFERENCES dbo.Lote(lotId),
    CONSTRAINT FK_Movimentacao_Origem  FOREIGN KEY (movOrigemLocalId)  REFERENCES dbo.[Local](locId),
    CONSTRAINT FK_Movimentacao_Destino FOREIGN KEY (movDestinoLocalId) REFERENCES dbo.[Local](locId),
    CONSTRAINT FK_Movimentacao_Usuario FOREIGN KEY (movUsuarioId)      REFERENCES dbo.Usuario(usuId),
    CONSTRAINT CK_Movimentacao_Tipo    CHECK (movTipo IN ('ENTRADA','SAIDA','TRANSFERENCIA','BAIXA','AJUSTE')),
    CONSTRAINT CK_Movimentacao_Qtde    CHECK (movQuantidade > 0)
);
GO

/* =============================================================================
   COMPRA (Fornecedor -> Central) — fluxo opcional, sugerido
   ============================================================================= */

CREATE TABLE dbo.PedidoCompra (
    pcoId          INT IDENTITY(1,1) NOT NULL,
    pcoFornecedorId INT              NOT NULL,
    pcoData        DATE              NOT NULL CONSTRAINT DF_PedidoCompra_Data DEFAULT (CAST(SYSDATETIME() AS DATE)),
    pcoStatus      VARCHAR(12)       NOT NULL CONSTRAINT DF_PedidoCompra_Status DEFAULT ('ABERTO'),
    pcoUsuarioId   INT               NOT NULL,
    CONSTRAINT PK_PedidoCompra            PRIMARY KEY (pcoId),
    CONSTRAINT FK_PedidoCompra_Fornecedor FOREIGN KEY (pcoFornecedorId) REFERENCES dbo.Fornecedor(forId),
    CONSTRAINT FK_PedidoCompra_Usuario    FOREIGN KEY (pcoUsuarioId)    REFERENCES dbo.Usuario(usuId),
    CONSTRAINT CK_PedidoCompra_Status     CHECK (pcoStatus IN ('ABERTO','RECEBIDO','CANCELADO'))
);
GO

CREATE TABLE dbo.PedidoCompraItem (
    pciId           INT IDENTITY(1,1) NOT NULL,
    pciPedidoCompraId INT             NOT NULL,
    pciProdutoId    INT               NOT NULL,
    pciQuantidade   DECIMAL(18,3)     NOT NULL,
    pciValor        DECIMAL(18,2)     NULL,
    CONSTRAINT PK_PedidoCompraItem         PRIMARY KEY (pciId),
    CONSTRAINT FK_PedidoCompraItem_Pedido  FOREIGN KEY (pciPedidoCompraId) REFERENCES dbo.PedidoCompra(pcoId),
    CONSTRAINT FK_PedidoCompraItem_Produto FOREIGN KEY (pciProdutoId)      REFERENCES dbo.Produto(proId),
    CONSTRAINT CK_PedidoCompraItem_Qtde    CHECK (pciQuantidade > 0)
);
GO

/* =============================================================================
   REQUISIÇÃO (Central -> Casa do Paciente) — com máquina de estados
   PEDIDO -> ENVIADO -> ENTREGUE -> CONFIRMADO | CONFIRMADO_COM_FALTA | RECUSADO
   ============================================================================= */

CREATE TABLE dbo.Requisicao (
    reqId          INT IDENTITY(1,1) NOT NULL,
    reqLocalDestinoId INT            NOT NULL,   -- Local SATELITE (casa do paciente)
    reqPacienteId  INT               NOT NULL,
    reqStatus      VARCHAR(22)       NOT NULL CONSTRAINT DF_Requisicao_Status DEFAULT ('PEDIDO'),
    reqNivelUrgencia VARCHAR(12)     NOT NULL CONSTRAINT DF_Requisicao_Urgencia DEFAULT ('PADRAO'),
    reqUsuarioSolicitanteId INT      NOT NULL,
    reqDataSolicitacao DATETIME2(0)  NOT NULL CONSTRAINT DF_Requisicao_DataSolic DEFAULT (SYSDATETIME()),
    reqDataEnvio   DATETIME2(0)      NULL,
    reqDataEntrega DATETIME2(0)      NULL,
    CONSTRAINT PK_Requisicao             PRIMARY KEY (reqId),
    CONSTRAINT FK_Requisicao_LocalDestino FOREIGN KEY (reqLocalDestinoId)       REFERENCES dbo.[Local](locId),
    CONSTRAINT FK_Requisicao_Paciente     FOREIGN KEY (reqPacienteId)           REFERENCES dbo.Paciente(pacId),
    CONSTRAINT FK_Requisicao_Solicitante  FOREIGN KEY (reqUsuarioSolicitanteId) REFERENCES dbo.Usuario(usuId),
    CONSTRAINT CK_Requisicao_Status   CHECK (reqStatus IN
        ('PEDIDO','SEPARADO','ENVIADO','ENTREGUE','CONFIRMADO','CONFIRMADO_COM_FALTA','RECUSADO')),
    CONSTRAINT CK_Requisicao_Urgencia CHECK (reqNivelUrgencia IN ('PADRAO','RAPIDO','EMERGENCIA'))
);
GO

-- Item POR PRODUTO. Modelo "em trânsito" com 3 quantidades:
--   solicitada (enfermeiro) -> enviada (farmácia separa/FEFO) -> recebida (enfermeiro confere).
-- O estoque só entra na Casa no recebimento. Lotes movidos ficam em Movimentacao (movRequisicaoId).
CREATE TABLE dbo.RequisicaoItem (
    rqiId            INT IDENTITY(1,1) NOT NULL,
    rqiRequisicaoId  INT               NOT NULL,
    rqiProdutoId     INT               NOT NULL,
    rqiQtdeSolicitada DECIMAL(18,3)    NOT NULL,
    rqiQtdeEnviada   DECIMAL(18,3)     NOT NULL CONSTRAINT DF_RequisicaoItem_Enviada DEFAULT (0),
    rqiQtdeRecebida  DECIMAL(18,3)     NOT NULL CONSTRAINT DF_RequisicaoItem_Recebida DEFAULT (0),
    -- Falta para o paciente = solicitado - recebido (coluna calculada e persistida).
    rqiFalta AS (rqiQtdeSolicitada - rqiQtdeRecebida) PERSISTED,
    CONSTRAINT PK_RequisicaoItem            PRIMARY KEY (rqiId),
    CONSTRAINT FK_RequisicaoItem_Requisicao FOREIGN KEY (rqiRequisicaoId) REFERENCES dbo.Requisicao(reqId),
    CONSTRAINT FK_RequisicaoItem_Produto    FOREIGN KEY (rqiProdutoId)    REFERENCES dbo.Produto(proId),
    CONSTRAINT CK_RequisicaoItem_Qtde       CHECK (rqiQtdeSolicitada > 0 AND rqiQtdeEnviada >= 0 AND rqiQtdeRecebida >= 0)
);
GO

-- FK de Movimentacao -> Requisicao (criada agora que a tabela Requisicao já existe).
ALTER TABLE dbo.Movimentacao
    ADD CONSTRAINT FK_Movimentacao_Requisicao
    FOREIGN KEY (movRequisicaoId) REFERENCES dbo.Requisicao(reqId);
GO

/* =============================================================================
   ALERTAS (para a Coordenação) — ex.: requisição confirmada com falta
   Notificação em tempo real (WebSocket) entra na Fase 5.
   ============================================================================= */

CREATE TABLE dbo.Alerta (
    aleId           INT IDENTITY(1,1) NOT NULL,
    aleTipo         VARCHAR(30)       NOT NULL,   -- ex.: 'CONFIRMADO_COM_FALTA','VALIDADE_PROXIMA'
    aleRequisicaoId INT               NULL,
    aleMensagem     NVARCHAR(500)     NOT NULL,
    aleLido         BIT               NOT NULL CONSTRAINT DF_Alerta_Lido DEFAULT (0),
    aleDataHora     DATETIME2(0)      NOT NULL CONSTRAINT DF_Alerta_DataHora DEFAULT (SYSDATETIME()),
    aleDestinoPerfil VARCHAR(20)      NOT NULL CONSTRAINT DF_Alerta_Destino DEFAULT ('ADMINISTRADOR'),
    CONSTRAINT PK_Alerta             PRIMARY KEY (aleId),
    CONSTRAINT FK_Alerta_Requisicao  FOREIGN KEY (aleRequisicaoId) REFERENCES dbo.Requisicao(reqId),
    CONSTRAINT CK_Alerta_Destino     CHECK (aleDestinoPerfil IN ('ADMINISTRADOR','FARMACEUTICO','ENFERMEIRO'))
);
GO

/* =============================================================================
   ÍNDICES DE APOIO (consultas frequentes)
   ============================================================================= */
CREATE INDEX IX_Local_Paciente          ON dbo.[Local](locPacienteId);
CREATE INDEX IX_Endereco_Paciente       ON dbo.Endereco(endPacienteId);
CREATE INDEX IX_Lote_Produto            ON dbo.Lote(lotProdutoId);
CREATE INDEX IX_Lote_Validade           ON dbo.Lote(lotValidade);          -- FEFO (Fase 2)
CREATE INDEX IX_EstoqueSaldo_Local      ON dbo.EstoqueSaldo(estLocalId);
CREATE INDEX IX_Movimentacao_Lote       ON dbo.Movimentacao(movLoteId);
CREATE INDEX IX_Movimentacao_DataHora   ON dbo.Movimentacao(movDataHora);
CREATE INDEX IX_Requisicao_Status       ON dbo.Requisicao(reqStatus);
CREATE INDEX IX_Requisicao_Paciente     ON dbo.Requisicao(reqPacienteId);
CREATE INDEX IX_Alerta_LidoDestino      ON dbo.Alerta(aleLido, aleDestinoPerfil);
GO

/* =============================================================================
   SEED MÍNIMO
   ============================================================================= */

-- Usuário Administrador inicial.
-- ATENÇÃO: substituir usuSenhaHash por um hash bcrypt real gerado pelo backend.
-- Placeholder abaixo corresponde à senha "admin123" (TROCAR EM PRODUÇÃO).
INSERT INTO dbo.Usuario (usuNome, usuEmail, usuSenhaHash, usuPerfil)
VALUES (N'Administrador', N'admin@homecare.local',
        '$2b$12$REPLACE_ME_COM_HASH_BCRYPT_REAL_xxxxxxxxxxxxxxxxxxxxxxx', 'ADMINISTRADOR');

-- Farmácia Central (Local raiz do estoque).
INSERT INTO dbo.[Local] (locNome, locTipo, locPacienteId)
VALUES (N'Farmácia Central', 'CENTRAL', NULL);

-- Unidades de medida básicas.
INSERT INTO dbo.Unidade (uniSigla, uniDescricao) VALUES
    ('UN',  N'Unidade'),
    ('CX',  N'Caixa'),
    ('AMP', N'Ampola'),
    ('FR',  N'Frasco'),
    ('CP',  N'Comprimido'),
    ('ML',  N'Mililitro'),
    ('MG',  N'Miligrama'),
    ('G',   N'Grama');
GO

PRINT 'Schema HomeCare criado com sucesso.';
GO
