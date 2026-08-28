# HomeCare Manager — Backend (FastAPI)

API de gestão de medicamentos e estoque para Home Care: auth JWT/RBAC + Grupos de Acesso,
estoque com motor FEFO, requisições (separação → envio → recebimento em trânsito),
NF-e, relatórios, log de auditoria, **cadastro de paciente completo** (endereço, escala de
plantão, prescrições, perdas) e alertas em tempo real (WebSocket).
**~123 endpoints REST + 1 WebSocket.**

## Requisitos

- Python 3.11+
- PostgreSQL 14+ acessível
- Banco criado a partir de `../database/schema.sql`

## Setup

```bash
# 1. Ambiente virtual
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Linux/macOS

# 2. Dependências
pip install -r requirements.txt

# 3. Configuração
copy .env.example .env        # Windows  (cp no Linux/macOS)
#  -> edite o .env: conexão do banco e JWT_SECRET

# 4. Banco de dados (no PostgreSQL)
#    createdb homecare   (ou: CREATE DATABASE homecare;)
#    psql -U postgres -d homecare -f ../database/schema.sql

# 5. Usuário administrador (gera hash bcrypt real)
python seed.py

# 6. Subir a API
uvicorn main:app --reload
```

> **Importante:** rode o `uvicorn` a partir desta pasta (`backend/`) — os imports
> são absolutos com raiz aqui (`from core...`, `from models...`).

## Testes automatizados

```bash
pip install -r requirements-dev.txt
pytest
```

A suíte (`tests/`) cria um banco isolado **`homecare_test`** na mesma instância a
partir do `schema.sql`, roda os fluxos críticos (auth/RBAC + login por id, FEFO,
separação/envio/recebimento em trânsito, falta/recusa/estorno, baixa + histórico,
NF-e, pedido de compra, dashboard, receitas/estoque mínimo, relatórios, grupos de
acesso, log de auditoria, autoatendimento, **escala/plantão, prescrição/solicitar e perdas**)
e descarta o banco ao final. **88 testes.**

## Acesso do Enfermeiro (Fase A)

- **Receitas** (`/pacientes/{id}/receitas`): cadastro com `consumo_diario` por item.
- **Estoque mínimo pela receita** (`/pacientes/{id}/estoque-baixo`): mínimo sugerido
  = `consumo diário × DIAS_COBERTURA_ESTOQUE` (padrão 7); marca `abaixo` e `sugestaoRepor`.
- **Resumo da Home** (`/pacientes/{id}/resumo`): paciente + pedidos abertos + estoque baixo.
- **Recebimento "em trânsito"**: na **separação** o estoque sai da Central e fica em trânsito;
  só entra na Casa no **recebimento** (ver seção "Requisições"). Item tem 3 quantidades:
  `rqiQtdeSolicitada/Enviada/Recebida`.
- **Autoatendimento**: `PUT /me` (nome) e `POST /me/senha` (exige a senha atual).
- **Casa automática**: ao cadastrar um paciente (ou ao criar a 1ª requisição) o sistema cria
  automaticamente o **almoxarifado satélite (Casa)** do paciente — `garantir_casa_do_paciente`.
- **Dados de demonstração de kits**: `python seed_demo_kits.py` faz backfill das Casas, cria
  pacientes/kits extras e gera uma requisição de exemplo a partir de um kit.
- **Dados de demonstração**: `python seed_demo.py` popula medicamentos, enfermeiros,
  pacientes (com Casa), vínculos e receitas (idempotente).

## Documentação interativa

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

### Como autenticar no /docs
1. `POST /api/v1/auth/login` com **username = ID do usuário (ou e-mail)** e **password = senha**.
2. Copie o `access_token` e clique em **Authorize** (cadeado) no topo do /docs.
3. As rotas protegidas passam a enviar o token automaticamente.

## Estrutura

```
backend/
├── main.py                # Entrypoint; monta /api/v1 e /docs
├── core/
│   ├── config.py          # Settings (.env): banco + JWT
│   ├── database.py        # Engine, SessionLocal, Base, get_db
│   └── security.py        # bcrypt + JWT
├── auth/
│   ├── dependencies.py    # get_current_user, require_perfil (RBAC)
│   └── router.py          # POST /login (retorna token + ambiente)
├── models/                # SQLAlchemy (espelham o schema.sql)
├── schemas/               # Pydantic (entrada/saída)
├── services/              # Lógica de negócio (estoque_service: FEFO/baixa/perda;
│                          #   requisicao_service; nfe_import_service; ws_manager)
├── utils/                 # nfe_parser.py (parse do XML de NF-e)
├── routers/               # auth, usuarios, fornecedores, pacientes, produtos, apoio,
│                          #   locais, lotes, estoque, nfe, requisicoes, alertas, compras,
│                          #   dashboard, relatorios, grupos_acesso, logs, ws
└── seed.py / seed_demo.py # admin inicial / dados de demonstração
```

> O `database/migrations/*.sql` guarda os ALTERs aplicados ao banco após o `schema.sql`
> inicial (campos do paciente, tabelas Escala/EscalaExclusao/Perda, extensões de prescrição, etc.).

## Estoque e NF-e (Fase 2)

- **Motor FEFO:** `saida-fefo` e `transferencia-fefo` consomem por produto, sempre
  priorizando o lote de validade mais próxima (pode gerar várias movimentações).
- **Movimentações** (`/estoque/...`): `entrada`, `ajuste`, `transferencia` (por lote),
  `saida-fefo`, `transferencia-fefo`. Cada operação grava `Movimentacao` (livro-razão)
  e atualiza `EstoqueSaldo` de forma coerente; saldo nunca fica negativo (erro → 409).
- **Consultas:** `GET /estoque/saldo/{local_id}`, `GET /estoque/alertas-validade?dias=30`,
  `GET /estoque/movimentacoes`.
- **Importação de NF-e:** `POST /nfe/importar` (upload do XML) → cadastra fornecedor,
  produtos e lotes automaticamente e lança as entradas na Central. Itens sem `<rastro>`
  (sem lote/validade) ficam como pendentes para entrada manual.

## RBAC (resumo)

| Recurso | Administrador | Farmacêutico | Enfermeiro |
|---|:--:|:--:|:--:|
| `/usuarios` | CRUD | — | — |
| `/fornecedores`, `/produtos`, `/apoio/*` | CRUD | CRUD | leitura |
| `/pacientes` (+ endereços) | CRUD | CRUD | leitura (só vinculados) |
| `/locais` | CRUD | CRUD | leitura |

**Acesso por paciente:** o Enfermeiro só enxerga/atende pacientes a que está
**vinculado** (tabela `PacienteTecnico`). Admin/Farmacêutico vinculam técnicos via
`POST /pacientes/{id}/tecnicos`. Requisitar/administrar para paciente não vinculado → 403.

Login retorna também o campo `ambiente` (`ADMINISTRATIVO` ou `ENFERMEIRO`),
que o frontend usa para decidir a interface de destino.

## Requisições (separação → envio → recebimento em trânsito)

- **Máquina de estados** (`/requisicoes`): `PEDIDO → SEPARADO → ENVIADO → ENTREGUE →
  CONFIRMADO | CONFIRMADO_COM_FALTA | RECUSADO`. Transições inválidas → HTTP 409.
- **Criar** (enfermeiro): produto+quantidade para o paciente (a Casa satélite precisa existir).
- **Separar** (`/separar`, farmácia): coleta por **FEFO** — o estoque sai da Central e fica
  **em trânsito** (`rqiQtdeEnviada`). **Enviar** (`/enviar`): despacha (só após separar).
- **Receber** (`/receber`, enfermeiro): confere a **quantidade recebida** item a item; o
  estoque entra na Casa nesse momento. **Confirmar** recebe tudo o que foi enviado.
  Falta (`rqiFalta = solicitada − recebida`) ou recusa geram **Alerta**. **Recusar** estorna.
- **Baixa por administração** (`POST /requisicoes/administracao`): BAIXA FEFO na Casa;
  histórico em `GET /pacientes/{id}/administracoes`.
- **Alertas** (`/alertas`): lista p/ Coordenação, marca como lido. `Movimentacao.movRequisicaoId`
  liga cada movimento à requisição.

## Painel administrativo, configurações e auditoria

- **Relatórios** (`/relatorios`): `requisicoes` (por status), `entregas` (com/sem falta),
  `movimentacoes` (livro-razão enriquecido, filtro por tipo).
- **Estoque do paciente** (`/pacientes/{id}/estoque`): saldo na Casa por produto, lotes/validade
  e sinal de mínimo da receita.
- **Grupos de Acesso** (`/grupos-acesso`): cada grupo libera **módulos** do painel; o usuário
  recebe `usuGrupoId` e o `/me` devolve `modulos` (Administrador vê tudo). Controla a
  visibilidade do menu — o RBAC dos 3 perfis continua protegendo o backend.
- **Log de auditoria** (`/logs`, Administrador): um **middleware** registra toda ação de
  escrita (POST/PUT/DELETE) com usuário, rota e status na tabela `LogAtividade`.

## Cadastro de Estoque / Produto (Fases 1–4)

- **Apoio** (`/apoio/...`): `unidades` (sigla única → 409; `uniAtivo`), `fabricantes`, **`formas-farmaceuticas`**,
  **`principios-ativos`** (catálogo), `grupos`, `subgrupos` — todos com `GET/POST/PUT`.
- **Produto** (`/produtos`):
  - `GET /produtos/grid` — **paginado** (`pagina`, `por_pagina`) com `busca`, filtros `grupo_id`/`subgrupo_id`/
    `ativo`/`estoque` (com/sem) e o **total de estoque** por produto.
  - `Produto` ganhou: `proGrupoId`, `proFormaId`, `proConcentracao`, `proUnidadeDosagemId`,
    `proUnidadeEntradaId`/`proUnidadeSaidaId`/`proFatorEntrada`, `proArmazenamento`, `proRefrigerado`;
    **princípios ativos** via M:N `ProdutoPrincipio` (`principio_ids` no create/update; `principios` no detalhe).
  - `GET /produtos/{id}/estoque` — **estoque total, última entrada e todos os lotes** (validade, data de
    entrada `lotCriadoEm`, quantidade) com flag de **vencimento próximo (≤30d)** ordenando os em alerta no topo.
- `GET /produtos` (lista simples) permanece para scanner/pedidos/prescrição.

- `GET /produtos/{id}/perdas` — **perdas de dosagem do produto** em todos os pacientes (data, dosagem,
  paciente, enfermeiro, motivo), com filtros `inicio`/`fim`/`paciente_id` e agregados (`total`, `totalQuantidade`).
- `GET /produtos/{id}/movimentacoes` — **extrato do livro-razão do produto** (ENTRADA/SAIDA/TRANSFERENCIA/
  BAIXA/PERDA/AJUSTE) com lote, origem/destino, usuário e **nº da requisição** (`requisicaoId`); filtros
  `inicio`/`fim` (data do movimento), `tipo` e `limite`; retorna `total`, `porTipo` (contagem) e `itens`.

> Módulo de Cadastro de Estoque/Produto **completo** (Fases 1–4).

## Cadastro de Paciente (escala, prescrição, perdas)

- **Paciente** (`/pacientes`): além de nome/CPF, agora `pacNascimento`, `pacResponsavel`,
  `pacTelefone1/2`; o create/update aceita o **endereço PRINCIPAL aninhado** (upsert numa só chamada).
- **Escala de plantão** (`/pacientes/{id}/escalas`): `GET` (por enfermeiro/período, ou todos),
  `POST` gera os plantões (regime `12x36|24x48|24x72|24x24`, `limpar_periodo` p/ regeneração limpa),
  `PATCH /{escId}` edita um plantão, `POST /editar-lote` edita todos de um enfermeiro,
  `POST /{escId}/substituir` (troca o enfermeiro com motivo), `POST /{escId}/excluir` (exclui com
  motivo → auditoria em `EscalaExclusao`), `GET /exclusoes`. `DELETE /{escId}` (remoção simples).
- **Prescrição** (= `Receita`/`ReceitaItem` estendidos): `recDescricao` (título), `recUsuarioId`
  (quem lançou), `recCriadoEm` (inclusão); item com `rciUnidadeId` e `rciModoAdministracao`.
  Uma prescrição tem **vários medicamentos**; janela de administração **≤ 30 dias**.
  `GET /receitas?arquivadas=` (ativas/arquivadas), `POST /receitas/{id}/arquivar` e `/desarquivar`,
  `POST /receitas/{id}/solicitar` (cria uma **Requisição** PEDIDO para separar/entregar na Casa).
- **Perdas** (`/pacientes/{id}/perdas`): registra a perda de dosagem (enfermeiro) e dá **baixa FEFO**
  na Casa com `movTipo = PERDA` (novo tipo de movimentação); `GET` lista (medicamento, dose, motivo).
- **Kits periódicos** (`/kits`): kit = conjunto de itens enviado ao paciente a cada N dias. CRUD
  (`GET /kits?paciente_id=`, `POST`, `PUT`, `DELETE`), **gerar agora** (`POST /kits/{id}/gerar` cria uma
  Requisição PEDIDO e reagenda) e **processar vencidos** (`POST /kits/processar`).
  - **Agendador interno (recomendado p/ deploy online):** o próprio backend roda um loop em segundo
    plano (`lifespan` no `main.py`) que processa os kits vencidos a cada `KIT_SCHEDULER_INTERVALO_SEG`
    (padrão 1h) — **sem cron externo nem .bat**. Ligado por padrão (`KIT_SCHEDULER_ENABLED=true`); fica
    desativado automaticamente no banco de teste. Ao subir, ele já recupera o que venceu enquanto esteve fora.
  - **Alternativa local (opcional):** `processar_kits.py` + `Iniciar/processar-kits.bat` para rodar 1x/dia
    via Agendador de Tarefas, caso prefira fora do processo do backend.

## Tempo real e Compras (Fase 5)

- **WebSocket** `GET /api/v1/ws/alertas?token=<JWT>` — só Admin/Farmacêutico. Recebe
  alertas de **emergência** (na criação) e **confirmado com falta** (na confirmação)
  em tempo real (`services/ws_manager.py`).
- **Pedido de Compra** (`/pedidos-compra`): criar / receber / cancelar. A entrada
  física no estoque permanece via NF-e ou entrada manual.
- **Dashboard** (`/dashboard/resumo`): agregados para o painel administrativo.

## Escopo

Completo: auth/RBAC + **login por ID** + Grupos de Acesso · CRUDs · estoque/FEFO/NF-e ·
requisições (separação/envio/recebimento em trânsito) + baixa por administração ·
dashboard · relatórios · pedido de compra · WebSocket · **log de auditoria** ·
**cadastro de paciente** (endereço, escala/plantão, prescrição, perdas).
Frontend (PWA do enfermeiro + painel administrativo) em `../frontend`.
**~123 endpoints REST + 1 WebSocket.**
