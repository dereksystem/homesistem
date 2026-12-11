# CLAUDE.md — Instruções para o Claude Code

Este arquivo é lido automaticamente pelo Claude Code ao iniciar uma sessão neste projeto.

---

## Sobre o Projeto

**Nome:** HomeCare Manager
**Tipo:** PWA (Progressive Web App) — Web Responsivo
**Domínio:** Gestão de medicamentos e estoque para serviços de Home Care
**Documentação completa:** `PROJETO_HOMECARE.md`

---

## Stack Definida

- **Banco de Dados:** PostgreSQL (via SQLAlchemy + psycopg 3)
- **Backend:** Python + FastAPI
- **Frontend:** React.js + Tailwind CSS
- **Autenticação:** JWT
- **Alertas:** WebSockets
- **Scanner:** ZXing ou Html5-QRCode (JS, via câmera do celular)

---

## Estrutura de Pastas Esperada

```
homecare/
├── backend/
│   ├── main.py              # Entrypoint FastAPI
│   ├── auth/                # JWT, RBAC, permissões
│   ├── routers/             # Rotas: pacientes, estoque, pedidos, xml
│   ├── models/              # Modelos SQLAlchemy / schemas Pydantic
│   ├── services/            # Lógica de negócio (FEFO, transferências)
│   └── utils/
│       └── nfe_parser.py    # Parse de XML de Nota Fiscal (NF-e)
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Dashboard.jsx       # Visão desktop farmácia
│   │   │   ├── Kanban.jsx          # Painel de pedidos
│   │   │   ├── Scanner.jsx         # Câmera + leitura de código de barras
│   │   │   ├── Pedidos.jsx         # Carrinho mobile do enfermeiro
│   │   │   └── Estoque.jsx         # Gestão de estoque satélite
│   │   ├── components/
│   │   └── App.jsx
│   └── public/
│       └── manifest.json           # Configuração PWA
├── database/
│   ├── schema.sql                  # DDL das tabelas SQL Server
│   └── procedures/                 # Stored procedures de estoque
├── PROJETO_HOMECARE.md             # Documentação completa do projeto
└── CLAUDE.md                       # Este arquivo
```

---

## Perfis de Usuário (RBAC)

| Perfil | Acesso |
|---|---|
| **Administrador** | Tudo: usuários, configurações, relatórios |
| **Farmacêutico** | Estoque, importar NF-e, aprovar e despachar pedidos |
| **Enfermeiro/Cuidador** | Scanner, solicitar pedidos, registrar administração |

---

## Regras de Negócio Críticas

1. **FEFO obrigatório:** ao separar ou transferir estoque, o sistema deve sempre priorizar o lote com data de validade mais próxima.
2. **Estoque Satélite:** cada "Casa de Paciente" é um almoxarifado independente vinculado ao paciente. O saldo de estoque deve ser calculado separadamente do estoque central da farmácia.
3. **Transferência rastreada:** toda movimentação entre Farmácia → Casa deve gerar registro com: usuário responsável, data/hora, lote, quantidade e destino.
4. **Baixa de medicamento:** ao confirmar administração via scanner, o sistema dá baixa no estoque satélite daquela casa especificamente.
5. **Alerta de urgência:** ao criar pedido com nível "Emergência", um evento WebSocket é emitido imediatamente para todos os usuários do perfil Farmacêutico conectados.

---

## Convenções de Código

- **Backend Python:** snake_case, type hints em todas as funções, docstrings em português
- **Frontend React:** componentes em PascalCase, hooks em camelCase, comentários em português
- **SQL:** nomes de tabelas em PascalCase (ex: `EstoqueFarmacia`, `CasaPaciente`), colunas em camelCase
- **API REST:** prefixo `/api/v1/` em todas as rotas

---

## Estado atual

Roadmap das Fases 1–5 concluído (auth/RBAC, CRUDs, estoque/FEFO, NF-e, requisições com
recebimento em trânsito, dashboard/kanban, WebSocket, relatórios, log de auditoria, pedido
de compra). **~123 endpoints REST + WebSocket · 88 testes.**

- **Cadastro de Paciente** reformulado em 6 abas: Principal (dados + endereço), Enfermeiro
  (vínculos + Escala/plantão por regime 12x36/24x48/24x72/24x24 com substituição/exclusão/
  edição em lote), Prescrição (multi-medicamento, arquivar, criar solicitação), **Kit** (kit
  periódico que gera requisição agendada a cada N dias — **agendador interno** no backend
  (`lifespan` em `main.py`); `processar_kits.py` + `.bat` são alternativa via SO), Envios, Perdas.
- **Casa automática:** ao cadastrar o paciente (ou na 1ª requisição) o sistema cria o almoxarifado
  satélite (Casa) — `estoque_service.garantir_casa_do_paciente`.
- **Cadastro de Estoque/Produto** (em fases): Fases 1–2 prontas (menu Estoque; grid de produtos
  paginado/busca/filtros; Aba Principal completa + cadastros rápidos; sub-CRUDs Unidade/Forma/
  Fabricante/Grupo/Sub grupo; Aba Estoque do medicamento com lotes/validade/alerta; Aba Perdas (Fase 3):
  perdas do produto em todos os pacientes com filtros de período/paciente + impressão; Aba Movimentação
  (Fase 4): extrato do livro-razão do produto — entradas/envios/baixas/perdas/ajustes com origem→destino,
  usuário e nº da requisição, filtros de período/tipo + impressão). **Módulo completo (Fases 1–4).**
- **Interface redesenhada** (design system por tokens em `frontend/src/index.css` +
  `tailwind.config.js`, tema claro/escuro, fontes **Public Sans + JetBrains Mono**); Painel =
  monitor de requisições em tela cheia.
- **UX / responsividade (Fase D):** painel **responsivo** (sidebar vira drawer; tabelas viram
  **cartões empilhados** no mobile via `hidden sm:block` + lista `sm:hidden`); navegação unificada
  em `src/menu.js` (alterna sidebar/topbar) + **busca Ctrl+K** (`CommandPalette`); header web com
  **`UserMenu`**; alertas com **fonte única** (`AlertsContext` — um só WebSocket p/ sino + dashboard);
  feedback por **toast** (`components/Toast.jsx`, `useToast`) e `Skeleton`/`EmptyState`/`IconBtn` no kit de UI.
- **Botão de informação por tela** (ⓘ no topo): textos centralizados em `frontend/src/pageInfo.js`
  (`PageInfoButton`). **Convenção:** ao criar ou mudar a função de uma tela, atualize a entrada
  correspondente nesse arquivo para a descrição não ficar desatualizada.
- **Confiabilidade de estoque e alertas:** o motor FEFO (`estoque_service.py`) nunca dispensa
  lote vencido — vale para separação de requisição, administração na casa e registro de perda,
  sem exceção; quando o envio tem cobertura mínima de validade (`Requisicao.reqCoberturaDias`,
  vinda do kit ou de prescrição com período), roda em **dois passes** (lotes que cobrem o período
  primeiro, depois os de validade curta) em vez de filtro rígido, para não deixar o estoque curto
  apodrecer. As linhas de saldo são travadas (`SELECT ... FOR UPDATE`) durante a movimentação para
  duas separações simultâneas não perderem uma baixa. Lote vencido vai para **quarentena**
  (`Local` global tipo `BLOQUEIO`, movimentação tipo `BLOQUEIO`): bloqueio **automático** na
  farmácia central pela varredura diária do agendador (`vencidos_service.py`); na casa do
  paciente a varredura só **alerta** (`VENCIDO_NA_CASA`) — o saldo só sai quando o enfermeiro
  confirma pela tela **Retirar vencidos** (`frontend/src/pages/enfermeiro/RetirarVencidos.jsx`).
  O WebSocket de alertas (`frontend/src/alerts/AlertsContext.jsx`) reconecta com backoff
  exponencial (1s→30s com jitter), mantém heartbeat ping/pong para detectar conexão morta que o
  `onclose` não vê, e reconcilia a lista a cada 60s; o indicador tem três estados (ao vivo /
  reconectando / offline).
- **Banco:** **PostgreSQL** (migrado do SQL Server). O `database/schema.sql` é a fonte da
  verdade (DDL puro, **identificadores entre aspas** para casar com o case que o ORM gera), mas
  **só serve para banco novo** — começa com `DROP TABLE ... CASCADE` e apaga tudo se rodado num
  banco em uso. Para atualizar um banco existente, use os scripts aditivos/idempotentes em
  `database/atualizacoes/*.sql`. As migrations T-SQL em `database/migrations/*.sql` são
  **históricas** (pré-migração) — ao mudar o modelo, atualize o `schema.sql`, o modelo SQLAlchemy
  e, se o banco de destino já tiver dados, acrescente um script em `database/atualizacoes/`.
  Conexão: `postgresql+psycopg` (vars `DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD` no `.env`).
- **Rodar (Windows):** `Iniciar/iniciar.bat`. O backend roda em `:8000`; se iniciado sem
  `--reload`, reinicie-o após mudanças de código.

> **Próximas fases (pendentes):** A — deploy online (HTTPS real com domínio, banco gerenciado +
> backups, segredos de produção, origem única); B — segurança & LGPD (CORS restrito, rate limit,
> política de senha, base legal/retenção); C — multi-tenant; E — funcionalidades (offline-first no
> PWA, push, BI/relatórios); F — piloto real. Detalhes no `README.md` (seção **Roadmap**).

> Documentação detalhada: `README.md` (raiz), `backend/README.md`, `frontend/README.md`.
> `PLANO_FASE1.md` é histórico (planejamento da Fase 1).

## gstack (recommended)

This project uses [gstack](https://github.com/garrytan/gstack) for AI-assisted workflows.
Install it for the best experience:

```bash
git clone --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack
cd ~/.claude/skills/gstack && ./setup --team
```

Skills like /qa, /ship, /review, /investigate, and /browse become available after install.
Use /browse for all web browsing. Use ~/.claude/skills/gstack/... for gstack file paths.
