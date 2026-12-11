# HomeCare Manager — Frontend

App **React + Vite + Tailwind** (PWA), com dois ambientes no mesmo código:
**app mobile do enfermeiro** (centrado no paciente) e **painel administrativo desktop**.
Ícones `lucide-react`, scanner por câmera `html5-qrcode`.

**Design system por tokens:** cores em variáveis CSS (`src/index.css`) mapeadas no
`tailwind.config.js` (`bg`, `panel`, `accent`, `dim`, `danger`…), **tema claro/escuro**
(atributo `data-theme` no `<html>`, hook `src/theme.js`, persistido em `homecare_theme`),
fontes **Public Sans + JetBrains Mono**. Componentes reutilizáveis em `components/ui.jsx`
(PageHeader, Btn, Card, Input, Select, Badge…). A paleta `brand` antiga ainda existe (legado).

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

## Login

`Login` por **ID do usuário** (ou e-mail), com **ver senha** (olho) e **"manter conectado"**.
O token vai para localStorage (lembrar) ou sessionStorage (`auth/tokenStore.js`). O `AuthContext`
valida em `/me` e expõe `perfil`, `ambiente` e `modulos`. Ao logar, o paciente ativo é zerado
(o app do enfermeiro sempre começa na seleção de paciente).

## Dois ambientes (ramifica pelo perfil após o login)

### Enfermeiro (mobile, centrado no paciente) — `src/pages/enfermeiro/`
- **Seleção de paciente** (`SelecionarPaciente`) — auto se houver só um vínculo;
  contexto em `patient/PatientContext`.
- **Home** (`HomePaciente`) — card hero + pedidos abertos + alertas de estoque baixo (`/resumo`).
- **Drawer (bottom sheet)** (`EnfermeiroLayout`): Administrar medicamento (scanner + histórico) ·
  **Registrar perda** · Estoque do paciente · Cadastro de receita · Pedido (**busca por nome/
  código de barras** ou scanner · **receber item a item** · histórico) · Alertas · Perfil.
- **Receber** (`ReceberPedido`): confere a quantidade recebida de cada item — total,
  parcial (faltantes) ou recusa (sempre gera alerta).

### Administrativo (desktop) — `src/pages/admin/`
Shell em app web (`DesktopLayout`: top bar com marca + tema + **menu de usuário** (`UserMenu`) e
header com breadcrumb clicável), com **navegação alternável** entre **menu lateral** (`Sidebar`,
seções recolhíveis — só a da tela atual abre) e **barra no topo** (`TopbarNav`, com menus suspensos);
a escolha persiste em `homecare_layout` (`layoutMode.js`). Itens vêm de uma **fonte única**
(`src/menu.js`), **filtrados pelos módulos do Grupo de Acesso**. Apoios da navegação: **busca Ctrl+K**
(`CommandPalette` — abre por atalho ou pelos campos de busca via evento `homecare:cmdk`) e **sino de
notificações** (`NotificationsBell`). Os alertas têm **fonte única** (`AlertsContext`): uma só conexão
WebSocket compartilhada pelo sino e pelo Dashboard. **Responsivo:** em telas pequenas (< `lg`) a
sidebar vira um **drawer** aberto por um botão hambúrguer na titlebar (fecha ao navegar/tocar fora),
o header e a titlebar se compactam, e tabelas largas rolam horizontalmente dentro do próprio card
(filtros e cabeçalho seguem fixos) — acessível em celular/tablet. Menu:
- **Início** (`Dashboard`) — KPIs clicáveis + **alertas ao vivo (WebSocket)**.
- **Painel** (`Kanban`) — **Monitor de Requisições em tela cheia** (sem sidebar, só botão
  "Voltar para o Início"): banner de emergências + colunas Abertas/Em trânsito/Entregues;
  **Separar** (slideover FEFO) → **Liberar envio**.
- **Cadastro de paciente** (`cadastros/PacienteForm` + grid em `CadastroPacientes`) — **6 abas**:
  Principal (dados + endereço) · Enfermeiro (vínculos + **Escala/calendário** por regime,
  `EscalaEnfermeiro`) · Prescrição (`PrescricaoPaciente`: multi-medicamento, arquivar, criar
  solicitação) · **Kit** (`KitPaciente`: itens + período semanal/quinzenal/mensal/personalizado;
  gera requisição agendada, com "gerar agora") · Envios (`EnviosPaciente`) · Perdas (`PerdasPaciente`).
  Dentro de **Cadastros** há a subseção recolhível **Estoque** com: **Produtos** (`CadastroProdutos` =
  grid paginado/busca/filtros → `ProdutoForm` com abas Principal + Estoque do medicamento `ProdutoEstoque` +
  Perdas `ProdutoPerdas` (filtros período/paciente + impressão) + Movimentação `ProdutoMovimentacao`
  (extrato do livro-razão: filtros período/tipo, resumo por tipo, nº da requisição + impressão)) e os
  catálogos de apoio **Unidade/Forma/Fabricante/Grupo/Sub grupo** (`CadastroEstoqueApoio`), cada um
  abrindo sua própria página.
- **Demais cadastros** — fornecedores, usuários.
- **Estoque · Operação** — entrada com XML, entrada manual, saldo e validade.
- **Compras** — pedidos de compra. **Relatórios** — requisições, entregas, movimentações.
- **Configurações** (`pages/admin/config/`) — Grupos de acesso e Log de atividades.

## Estrutura

```
frontend/
├── vite.config.js            # proxy /api -> backend (ws: true); porta 5173
├── tailwind.config.js        # tokens (var CSS) + darkMode + fontes + animações
├── public/                   # manifest PWA, service worker, ícones
└── src/
    ├── main.jsx              # bootstrap + AuthProvider + PatientProvider
    ├── App.jsx               # rotas (ramifica admin/enfermeiro; /painel em tela cheia)
    ├── index.css             # tokens claro/escuro (var CSS), .mono/.num, keyframes
    ├── theme.js              # hook useTheme (data-theme + localStorage)
    ├── api/client.js         # axios + JWT (tokenStore) + logout no 401
    ├── auth/AuthContext.jsx  # login(lembrar), /me (perfil, modulos), sessão
    ├── auth/tokenStore.js    # token em local/sessionStorage ("manter conectado")
    ├── patient/PatientContext.jsx   # paciente ativo da sessão
    ├── menu.js               # fonte única das áreas de navegação (sidebar/topbar/Ctrl+K)
    ├── layoutMode.js         # hook do modo de navegação (sidebar | topbar), persistido
    ├── components/           # DesktopLayout, Sidebar, TopbarNav, CommandPalette (Ctrl+K),
    │                         #   NotificationsBell, EnfermeiroLayout, ScannerModal,
    │                         #   ProtectedRoute, ui.jsx (kit de UI)
    └── pages/                # Login, enfermeiro/*, admin/*, admin/cadastros/*, admin/config/*
```

## PWA

`public/manifest.webmanifest` + `public/sw.js` tornam o app instalável. O service worker
é registrado só em produção.
