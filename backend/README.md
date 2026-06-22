# HomeCare Manager — Backend (FastAPI)

API de gestão de medicamentos e estoque para Home Care: auth JWT/RBAC + Grupos de Acesso,
estoque com motor FEFO, requisições (separação → envio → recebimento em trânsito),
NF-e, relatórios, log de auditoria e alertas em tempo real (WebSocket).
**61 endpoints REST + 1 WebSocket.**

## Requisitos

- Python 3.11+
- SQL Server acessível + **ODBC Driver 17 (ou 18) for SQL Server**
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

# 4. Banco de dados (no SQL Server)
#    Execute ../database/schema.sql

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

A suíte (`tests/`) cria um banco isolado **`HomeCare_Test`** na mesma instância a
partir do `schema.sql`, roda os fluxos críticos (auth/RBAC + login por id, FEFO,
separação/envio/recebimento em trânsito, falta/recusa/estorno, baixa + histórico,
NF-e, pedido de compra, dashboard, receitas/estoque mínimo, relatórios, grupos de
acesso, log de auditoria, autoatendimento) e descarta o banco ao final. **43 testes.**

## Acesso do Enfermeiro (Fase A)

- **Receitas** (`/pacientes/{id}/receitas`): cadastro com `consumo_diario` por item.
- **Estoque mínimo pela receita** (`/pacientes/{id}/estoque-baixo`): mínimo sugerido
  = `consumo diário × DIAS_COBERTURA_ESTOQUE` (padrão 7); marca `abaixo` e `sugestaoRepor`.
- **Resumo da Home** (`/pacientes/{id}/resumo`): paciente + pedidos abertos + estoque baixo.
- **Recebimento "em trânsito"**: na **separação** o estoque sai da Central e fica em trânsito;
  só entra na Casa no **recebimento** (ver seção "Requisições"). Item tem 3 quantidades:
  `rqiQtdeSolicitada/Enviada/Recebida`.
- **Autoatendimento**: `PUT /me` (nome) e `POST /me/senha` (exige a senha atual).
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
├── services/              # Lógica de negócio (estoque_service: FEFO; nfe_import_service)
├── utils/                 # nfe_parser.py (parse do XML de NF-e)
├── routers/               # usuarios, fornecedores, pacientes, produtos, locais, apoio,
│                          #   lotes, estoque, nfe
└── seed.py                # Cria o admin inicial
```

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
dashboard · relatórios · pedido de compra · WebSocket · **log de auditoria**.
Frontend (PWA do enfermeiro + painel administrativo) em `../frontend`.
**61 endpoints REST + 1 WebSocket.**
