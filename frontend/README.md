# HomeCare Manager — Frontend (PWA)

App web responsivo (mobile-first) em **React + Vite + Tailwind**, com scanner de
código de barras pela câmera. Fase 3 do projeto.

## Requisitos

- Node 18+ (testado com Node 24)
- Backend rodando (ver `../backend`) em `http://localhost:8000`

## Setup

```bash
npm install
npm run dev      # http://localhost:5173
```

O Vite faz proxy de `/api` para o backend (`http://localhost:8000`), então **suba
o backend antes** (`cd ../backend && uvicorn main:app --reload`).

Build de produção:

```bash
npm run build    # gera dist/
npm run preview  # serve o build localmente
```

## Estrutura

```
frontend/
├── index.html
├── vite.config.js          # proxy /api -> backend; porta 5173
├── tailwind.config.js
├── public/
│   ├── manifest.webmanifest # PWA (instalável)
│   ├── sw.js                # service worker (cache do shell)
│   └── icons/               # ícones 192/512
└── src/
    ├── main.jsx            # bootstrap + registro do SW (em prod)
    ├── App.jsx             # rotas (react-router)
    ├── api/client.js       # axios + injeção do JWT + logout no 401
    ├── auth/AuthContext.jsx# login, /me, sessão (localStorage)
    ├── components/         # Layout (nav inferior), ProtectedRoute
    └── pages/              # Login, Home, Scanner, Pedidos, Perfil
```

## Scanner

`src/pages/Scanner.jsx` usa **html5-qrcode** (EAN-13/8, UPC, Code-128/39).
Fluxo: bipa o código → `GET /produtos/por-ean/{ean}` → `GET /lotes?produto_id=`
→ mostra nome, EAN e lotes com validade (destaque **FEFO** no primeiro lote,
amarelo se vence em ≤30 dias, vermelho se vencido).

Há **busca manual** por EAN (fallback para desktop sem câmera e para testes).

> A câmera exige contexto seguro: funciona em `localhost` e em `https://`.
> Para usar no **celular pela rede**, rode em HTTPS:
> ```bash
> npm run dev:https   # serve em https://<ip-da-maquina>:5173 (certificado autoassinado)
> ```
> Aceite o aviso de certificado no navegador do celular; a câmera passa a ser liberada.

## Pedidos / Requisições (Fase 4)

`src/pages/Pedidos.jsx`: carrinho do enfermeiro. Cria requisição (paciente +
urgência + itens adicionados **manualmente ou via scanner** — `components/ScannerModal.jsx`),
lista as requisições com status coloridos e os botões do ciclo de vida
(Enviar → Recebi → Confirmar/Recusar) consumindo `/requisicoes`.

## Dois ambientes (mesmo app)

Após o login, o app ramifica pelo **ambiente** (derivado do perfil):
- **ENFERMEIRO** → app mobile **centrado no paciente**:
  - **Seleção de paciente** (`/selecionar-paciente`): escolhe a quem vai atender;
    auto-seleciona se houver apenas um vínculo (contexto em `patient/PatientContext`).
  - **Home do paciente**: dados + pedidos em aberto + alertas de estoque baixo (`/resumo`).
  - **Botão flutuante (FAB) + menu**: Estoque do paciente · Cadastro de receita ·
    Pedido (realizar / receber / histórico) · Perfil. Telas em `src/pages/enfermeiro/`.
  - **Estoque do paciente**: saldo na Casa por medicamento, lotes/validade (com
    destaque de vencimento) e sinal de estoque abaixo do mínimo da receita.
  - **Receber pedido item a item**: confere a quantidade recebida de cada medicamento;
    total, parcial (com faltantes) ou recusa — sempre gerando alerta em falta/recusa.
- **ADMINISTRADOR/FARMACEUTICO** → painel desktop (`components/DesktopLayout.jsx`)
  com sidebar e as telas em `src/pages/admin/`:
  - **Dashboard** — cards (farmácia, casas, em trânsito, pacientes…) + **alertas ao vivo (WebSocket)**.
  - **Kanban** — requisições por status; botão *Separar e enviar (FEFO)* na coluna Novos.
  - **Importar NF-e** — drag-and-drop do XML.
  - **Compras** — Pedido de Compra (criar / receber / cancelar).
  - **Estoque** — saldo por local + alertas de validade.

O Dashboard abre um WebSocket em `/api/v1/ws/alertas?token=…` (proxy precisa de `ws: true`)
e recebe alertas de **emergência** e **confirmado com falta** em tempo real.

## Escopo

Fases 3–5 completas: PWA do enfermeiro (scanner + pedidos) e painel administrativo
desktop (dashboard, kanban, importar XML, compras, estoque) com alertas em tempo real.
