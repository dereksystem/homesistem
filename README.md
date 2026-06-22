# HomeCare Manager

Sistema de **gestão de medicamentos e estoque para serviços de Home Care**, integrando a
farmácia central com os estoques nas casas dos pacientes. Conecta o **enfermeiro em campo**
(app mobile/PWA) com a **equipe da farmácia** (painel administrativo desktop) em tempo real.

> Status: backend + frontend completos e testados contra SQL Server.
> **61 endpoints REST + WebSocket · 43 testes automatizados.**

---

## Stack

| Camada | Tecnologia |
|---|---|
| Banco de dados | **SQL Server 2022** (instância `localhost\HOMESISTEM`, base `HomeCare`) |
| Backend / API | **Python + FastAPI** + SQLAlchemy (pyodbc) |
| Frontend | **React + Vite + Tailwind** (PWA), `lucide-react`, `html5-qrcode` |
| Auth | JWT + RBAC (3 perfis) + Grupos de Acesso |
| Tempo real | WebSockets (FastAPI) |
| Testes / CI | pytest + GitHub Actions (SQL Server em container) |

---

## Funcionalidades

### App do Enfermeiro (mobile / PWA) — centrado no paciente
- **Login por ID** (ou e-mail) → **seleção do paciente** que vai atender (auto se houver só um vínculo).
- **Home do paciente**: dados, pedidos em aberto e **alertas de estoque baixo** (mínimo da receita).
- **Menu (FAB)**: Administrar medicamento (por **scanner**) + histórico · Estoque do paciente ·
  Cadastro de receita (dose, frequência, **consumo diário**, período de validade, orientações) ·
  Pedido (realizar · **receber item a item** · histórico) · Perfil.
- **Recebimento "em trânsito"**: o estoque só entra na Casa quando o enfermeiro confere
  cada item; total / parcial (com faltantes) / recusa — sempre gerando alerta.
- **RBAC por paciente**: só acessa pacientes a que está vinculado.

### Painel Administrativo (desktop)
- **Dashboard** com cards clicáveis e **alertas em tempo real (WebSocket)**.
- **Painel** (kanban) por status, **priorizando emergências**; **separação** antes do envio.
- **Cadastro**: pacientes (+ vínculo de enfermeiros), produtos, unidades/marcas/grupos, lotes,
  fornecedores, usuários (+ grupo de acesso).
- **Estoque**: entrada com XML (NF-e), entrada manual, saldo e validade. Motor **FEFO**
  (consome o lote de validade mais próxima).
- **Movimentação**: pedidos de compra.
- **Relatórios**: requisições por status, entregas com/sem falta, movimentações.
- **Configurações**: **Grupos de Acesso** (módulos por grupo controlam o menu) e
  **Log de auditoria** (toda ação de escrita registrada por usuário).

---

## Como rodar

Pré‑requisitos: **SQL Server** com ODBC Driver 17/18, **Python 3.11+**, **Node 18+**.

```bash
# 1) Banco — execute o schema no SQL Server
#    database/schema.sql   (cria a base HomeCare e as tabelas)

# 2) Backend
cd backend
python -m venv .venv && .venv\Scripts\activate     # Windows
pip install -r requirements.txt
copy .env.example .env        # ajuste a conexão do banco + JWT_SECRET
python seed.py                # cria o admin (hash bcrypt real)
python seed_demo.py           # (opcional) dados de demonstração
uvicorn main:app --reload     # http://localhost:8000/docs

# 3) Frontend
cd ../frontend
npm install
npm run dev                   # http://localhost:5173  (proxy /api -> :8000)
```

### Acessos de demonstração (após `seed.py` + `seed_demo.py`)
| Ambiente | Login | Senha |
|---|---|---|
| Administrativo | `1` (id) ou `admin@homecare.local` | `admin123` |
| Enfermeiro | `enfermeiro@homecare.local` | `enfermeiro123` |
| Enfermeiros (demo) | `bruno@` · `carla@` · `diego@homecare.local` | `123456` |

> O **login é pelo ID** do usuário (visível em Cadastro → Usuários); o e‑mail segue
> cadastrado para login e futura recuperação de senha.

---

## Testes

```bash
cd backend
pip install -r requirements-dev.txt
pytest          # 43 testes
```
A suíte cria um banco isolado `HomeCare_Test` a partir do `schema.sql` e o descarta ao final.
O CI (`.github/workflows/ci.yml`) roda os testes com um SQL Server em container.

---

## Estrutura do repositório

```
.
├── backend/        API FastAPI (core, auth, models, schemas, services, routers, tests)
├── frontend/       App React/Vite (pages/enfermeiro, pages/admin, components, ...)
├── database/
│   └── schema.sql  DDL do SQL Server (fonte da verdade do schema)
├── Documentacao/   Diagramas (ER) e mapa de telas
├── PROJETO_HOMECARE.md / PLANO_FASE1.md   Visão e plano
└── .github/workflows/ci.yml               CI (pytest + SQL Server)
```

Documentação detalhada de cada parte: [`backend/README.md`](backend/README.md) e
[`frontend/README.md`](frontend/README.md). API interativa em `http://localhost:8000/docs`.
