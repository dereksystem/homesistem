# HomeCare Manager — Frontend

App **React + Vite + Tailwind** (PWA), com dois ambientes no mesmo código:
**app mobile do enfermeiro** (centrado no paciente) e **painel administrativo desktop**.
Ícones `lucide-react`, scanner por câmera `html5-qrcode`, tipografia Inter.

## Requisitos

- Node 18+ (testado com Node 24)
- Backend rodando (ver `../backend`) em `http://localhost:8000`

## Setup

```bash
npm install
npm run dev        # http://localhost:5173  (proxy /api -> :8000, inclusive WebSocket)
npm run dev:https  # idem em HTTPS (câmera do celular pela rede)
npm run build      # build de produção (dist/)
```

> Suba o backend antes. A câmera do scanner exige contexto seguro (`localhost` ou `https://`).

## Dois ambientes (ramifica pelo perfil após o login)

Login por **ID do usuário** (ou e-mail). O `AuthContext` valida em `/me` e expõe `perfil`,
`ambiente` e `modulos` (Grupos de Acesso).

### Enfermeiro (mobile, centrado no paciente) — `src/pages/enfermeiro/`
- **Seleção de paciente** (`SelecionarPaciente`) — auto se houver só um vínculo;
  contexto em `patient/PatientContext`.
- **Home** (`HomePaciente`) — dados + pedidos abertos + alertas de estoque baixo (`/resumo`).
- **FAB + menu** (`EnfermeiroLayout`): Administrar medicamento (scanner + histórico) ·
  Estoque do paciente · Cadastro de receita (dose, frequência, consumo diário, período,
  orientações) · Pedido (realizar · **receber item a item** · histórico) · Perfil.
- **Receber** (`ReceberPedido`): confere a quantidade recebida de cada item — total,
  parcial (faltantes) ou recusa (sempre gera alerta).

### Administrativo (desktop) — `src/pages/admin/`
Sidebar (`DesktopLayout`) agrupada e **filtrada pelos módulos do Grupo de Acesso**:
- **Início** (`Dashboard`) — cards clicáveis + **alertas ao vivo (WebSocket)**.
- **Painel** (`Kanban`) — requisições por status, emergências primeiro; **Separar (por
  validade)** → **Liberar para envio**.
- **Cadastro** — pacientes (+ vínculo de enfermeiros), produtos, unidades/marcas/grupos,
  lotes, fornecedores, usuários (+ grupo).
- **Estoque** — entrada com XML, entrada manual, saldo e validade.
- **Movimentação** — pedidos de compra. **Relatórios** — requisições, entregas, movimentações.
- **Configurações** (`pages/admin/config/`) — Grupos de acesso e Log de atividades.

## Estrutura

```
frontend/
├── vite.config.js            # proxy /api -> backend (ws: true); porta 5173
├── tailwind.config.js        # tema (Inter, paleta brand, sombras)
├── public/                   # manifest PWA, service worker, ícones
└── src/
    ├── main.jsx              # bootstrap + AuthProvider + PatientProvider
    ├── App.jsx               # rotas (ramifica admin/enfermeiro)
    ├── index.css             # base + classes utilitárias (.card, .btn-primary, .input)
    ├── api/client.js         # axios + JWT + logout no 401
    ├── auth/AuthContext.jsx  # login, /me (perfil, modulos), sessão
    ├── patient/PatientContext.jsx   # paciente ativo da sessão
    ├── components/           # DesktopLayout, EnfermeiroLayout, ScannerModal, ProtectedRoute
    └── pages/                # Login, enfermeiro/*, admin/*, admin/config/*
```

## PWA

`public/manifest.webmanifest` + `public/sw.js` tornam o app instalável. O service worker
é registrado só em produção.
