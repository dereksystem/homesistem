# HomeCare Manager

Sistema de **gestão de medicamentos e estoque para serviços de Home Care**, integrando a
farmácia central com os estoques nas casas dos pacientes. Conecta o **enfermeiro em campo**
(app mobile/PWA) com a **equipe da farmácia** (painel administrativo desktop) em tempo real.

> Status: backend + frontend completos, rodando contra PostgreSQL.
> **~123 endpoints REST + WebSocket · 88 testes automatizados.**
> Módulo de **Cadastro de Estoque/Produto** completo (Fases 1–4) e **Kit periódico** do paciente
> (gera requisição agendada — agendador interno no backend, sem cron externo). A **Casa** do paciente
> é criada automaticamente. Interface **responsiva** (admin acessível em qualquer dispositivo) com
> design system (tema claro/escuro), navegação unificada (sidebar/topbar + Ctrl+K), botão de
> informação por tela, feedback por toast, skeletons e estados-vazio. Veja o **[Roadmap](#roadmap--próximas-fases)**.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Banco de dados | **PostgreSQL 16** (base `homecare`) |
| Backend / API | **Python + FastAPI** + SQLAlchemy (psycopg 3) |
| Frontend | **React + Vite + Tailwind** (PWA), `lucide-react`, `html5-qrcode` |
| Design | Design system por tokens (variáveis CSS), **tema claro/escuro**, fontes **Public Sans + JetBrains Mono** |
| Auth | JWT + RBAC (3 perfis) + Grupos de Acesso · "manter conectado" (local/sessionStorage) |
| Tempo real | WebSockets (FastAPI) |
| Testes / CI | pytest + GitHub Actions (PostgreSQL em container) |

---

## Funcionalidades

### Login
- **Login por ID** (ou e-mail) com opção de **ver a senha** e **"manter conectado"**
  (token em localStorage = persiste; desmarcado = só a sessão). Ao reconectar, o app
  do enfermeiro sempre volta para a tela de seleção de paciente.

### App do Enfermeiro (mobile / PWA) — centrado no paciente
- **Seleção do paciente** que vai atender (auto se houver só um vínculo).
- **Home do paciente** (card hero): dados, pedidos em aberto e **alertas de estoque baixo**.
- **Menu (drawer)**: Administrar medicamento (por **scanner**) + histórico · **Registrar perda**
  de dosagem · **Retirar vencidos** (lotes vencidos que ainda estão na casa: o enfermeiro separa
  fisicamente, marca a quantidade e confirma — só então o saldo sai da casa e vai para a
  quarentena da farmácia) · Estoque do paciente · Cadastro de receita · Pedido (**busca por
  nome/código de barras** ou scanner · **receber item a item** · histórico) · Alertas · Perfil.
- **Recebimento "em trânsito"**: o estoque só entra na Casa quando o enfermeiro confere
  cada item; total / parcial (com faltantes) / recusa — sempre gerando alerta.
- **RBAC por paciente**: só acessa pacientes a que está vinculado.

### Painel Administrativo (desktop)
- **Shell estilo Windows 11**: titlebar com toggle de tema, sidebar e topbar.
- **Dashboard** com cards clicáveis e **alertas em tempo real (WebSocket)**.
- **Painel** = **Monitor de Requisições Ativas** em **tela cheia** (sem menu lateral, só um
  botão "Voltar para o Início"): banner de emergências + colunas Abertas/Em trânsito/Entregues,
  com **separação** (slideover FEFO) antes do envio.
- **Cadastro de Paciente em 6 abas**:
  - **Principal** — dados completos (nome, CPF, nascimento, responsável, telefones) + endereço.
  - **Enfermeiro** — vínculo de múltiplos enfermeiros + **Escala/calendário** por regime de
    plantão (12x36 / 24x48 / 24x72 / 24x24) com visões Diário/Semanal/Quinzenal/Mensal,
    multi-enfermeiro, **substituir**/**editar**/**excluir** plantão (com motivo) e edição em lote.
  - **Prescrição** — medicação/dose/unidade/modo/período + janela ≤30 dias; **arquivar**,
    usar arquivada como base e **criar solicitação** (requisição) a partir da prescrição.
  - **Kit** — kit enviado periodicamente ao paciente: itens (produto + quantidade) e período
    (semanal/quinzenal/mensal ou personalizado). Gera **requisição agendada** a cada período
    (botão "gerar agora" + job diário `processar_kits.py`). Cada envio exige lote com validade
    que cubra o período do kit (prescrição com período ativo exige o mesmo, pelos dias restantes);
    se nenhum lote cobrir, o envio **não é recusado** — sai mesmo assim e dispara o alerta
    `ENVIO_VALIDADE_CURTA`.
  - **Envios** — solicitações do paciente filtradas por período.
  - **Perdas** — perdas de dosagem lançadas pelo enfermeiro (com baixa FEFO).
- **Cadastro · Estoque** (módulo de produto):
  - **Produto** — grid com **paginação, busca e filtros** (grupo/subgrupo/estoque/ativo) + form em abas:
    **Principal** (nome, **princípios ativos** (vários), forma farmacêutica, concentração, unidade da
    dosagem, fabricante, **unidade entrada/saída + fator**, armazenamento/refrigerado, grupo/subgrupo),
    **Estoque do medicamento** (lotes c/ validade/entrada, total, última entrada, **alerta de vencimento**),
    **Perdas** (perdas de dosagem do produto em todos os pacientes — data, dosagem, paciente, enfermeiro,
    motivo; filtros de período/paciente + impressão) e **Movimentação** (extrato do livro-razão do produto:
    entradas/envios/baixas/perdas/ajustes com lote, origem→destino, usuário e nº da requisição; filtros de
    período/tipo + resumo por tipo + impressão).
  - Sub-cadastros: **Unidade** (com ativo), **Forma farmacêutica**, **Lab/Fabricante**, **Grupo**, **Sub grupo**.
- **Demais cadastros**: fornecedores, usuários (+ grupo).
- **Estoque (operação)**: entrada com XML (NF-e), entrada manual, saldo e validade. Motor **FEFO**
  — nunca dispensa lote vencido (separação de requisição, administração na casa e registro de
  perda), com trava de linha de saldo (`SELECT ... FOR UPDATE`) para duas separações simultâneas
  não perderem uma baixa. Lote vencido vai para **quarentena** (almoxarifado global, movimentação
  rastreada própria): bloqueio **automático** na farmácia central (varredura diária); na casa do
  paciente a varredura só **alerta** (`VENCIDO_NA_CASA`) — o saldo sai quando o enfermeiro confirma
  pela tela "Retirar vencidos".
- **Movimentação**: pedidos de compra. **Relatórios**: requisições, entregas, movimentações.
- **Configurações**: **Grupos de Acesso** e **Log de auditoria**.

### Módulo de Cadastro de Estoque/Produto (em fases)

| Fase | Escopo | Status |
|---|---|---|
| 1 | Menu Estoque · grid de produtos (paginação/busca/filtros) · Aba **Principal** (todos os campos + cadastros rápidos) · sub-CRUDs (Unidade/Forma/Fabricante/Grupo/Sub grupo) | ✅ concluída |
| 2 | Aba **Estoque do medicamento** (lotes + validade/entrada + total + última entrada + alerta de vencimento) | ✅ concluída |
| 3 | Aba **Perdas** (por produto: data, dosagem, paciente, enfermeiro + filtros de período/paciente + impressão) | ✅ concluída |
| 4 | Aba **Movimentação** (entradas/envios/baixas/perdas/ajustes por período + tipo + nº da requisição + impressão) | ✅ concluída |

---

## Como rodar

Pré‑requisitos: **PostgreSQL 14+**, **Python 3.11+**, **Node 18+**.

> **Atalho (Windows):** após a configuração inicial, `Iniciar/iniciar.bat` sobe o backend
> (com `--reload`) e o frontend em janelas separadas e abre o navegador. `Iniciar/parar.bat` encerra.

```bash
# 1) Banco — crie a base e aplique o schema no PostgreSQL
#    createdb homecare
#    psql -U postgres -d homecare -f database/schema.sql

# 2) Backend
cd backend
python -m venv .venv && .venv\Scripts\activate     # Windows
pip install -r requirements.txt
copy .env.example .env        # ajuste a conexão do banco + JWT_SECRET
python seed.py                # cria o admin (hash bcrypt real)
python seed_demo.py           # (opcional) dados de demonstração
python seed_demo_kits.py      # (opcional) kits periódicos + backfill das Casas
uvicorn main:app --reload     # http://localhost:8000/docs

# 3) Frontend
cd ../frontend
npm install
npm run dev                   # http://localhost:5173  (proxy /api -> :8000)
```

### Banco: criar do zero × atualizar banco existente

- **Banco novo** (sem dados): aplique `database/schema.sql` — é a fonte da verdade do schema.
- **Banco que já tem dados** (desenvolvimento, homologação, produção): **nunca** rode o
  `schema.sql` nele. Ele começa com `DROP TABLE ... CASCADE` — aplicado a um banco em uso, **apaga
  todos os dados**. Em vez disso, rode os scripts aditivos e idempotentes em
  `database/atualizacoes/*.sql` (rodar duas vezes não causa erro nem duplica nada), por exemplo:
  ```bash
  psql -U postgres -d homecare -f database/atualizacoes/2026-08-28-confiabilidade-estoque.sql
  ```
  Cada script documenta no próprio cabeçalho o que muda e por quê.

### Acessar pela rede local (celular/tablet/outro PC)

O frontend é exposto na rede (`host: true` no `vite.config.js`) e o backend ouve em `0.0.0.0`.
Os dispositivos acessam **só o frontend** — o Vite encaminha `/api` e o WebSocket para o backend.

1. **Libere o firewall** (uma vez, como Administrador): execute `Iniciar/liberar-rede.bat`
   (abre as portas TCP **5173** e **8000** nos perfis Privado/Domínio).
2. **A rede precisa estar como "Privada"**, não "Pública" (o firewall bloqueia entrada em redes
   públicas). Em PowerShell (Admin): `Set-NetConnectionProfile -InterfaceAlias "<nome>" -NetworkCategory Private`.
3. Descubra o IP da máquina (mostrado pelo `iniciar.bat`, ou `ipconfig`) e, no outro dispositivo,
   acesse **`http://<IP-da-maquina>:5173`** (ex.: `http://192.168.10.106:5173`).

### Câmera/scanner no celular (função "bipar") — HTTPS confiável (mkcert)

Navegadores só liberam a câmera em *contexto seguro* (`localhost` ou `https://`). Por IP via
`http://` o scanner não abre a câmera (o leitor agora mostra essa mensagem em vez de fechar calado).
No **iOS/Safari** o autoassinado não basta — é preciso um certificado **confiável**. Solução
recomendada (funciona em Android e iOS): **mkcert**.

1. **Gere o certificado** (uma vez, e de novo se o IP mudar): `Iniciar/gerar-certificado.bat`.
   Isso instala uma CA local no PC, gera `frontend/certs/{cert,key}.pem` para o IP da rede e publica
   a CA em `frontend/public/rootCA.pem`. O `vite.config.js` usa esse certificado automaticamente.
2. **Suba em HTTPS:** `Iniciar/iniciar-https.bat` → `https://<IP>:5173`.
3. **Instale a CA no aparelho** (uma vez por dispositivo) — acesse `https://<IP>:5173/rootCA.pem`:
   - **Android:** baixe o arquivo → *Configurações → Segurança → Mais → Criptografia e credenciais →
     Instalar um certificado → Certificado CA* → selecione o `rootCA.pem`.
   - **iPhone/iPad:** baixe o perfil → *Ajustes → Geral → VPN e Gerenciamento de Dispositivos* →
     instale o perfil → depois *Ajustes → Geral → Sobre → Configurações de Confiança de Certificado*
     → **ative a confiança total** para a CA do mkcert.
4. Abra o app pelo `https://<IP>:5173`, vá ao leitor e **permita o acesso à câmera**.

> Sem instalar a CA (passo 3), o navegador mostra aviso de certificado; no Android dá pra "Continuar",
> mas no iOS a câmera continua bloqueada. Por isso o passo 3 é o que garante os dois sistemas.
> O `frontend/certs/` (com a chave privada) e o binário do mkcert ficam fora do Git (`.gitignore`).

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
pytest          # 88 testes
```
A suíte cria um banco isolado `homecare_test` a partir do `schema.sql` e o descarta ao final.
O CI (`.github/workflows/ci.yml`) roda os testes com um PostgreSQL em container.

---

## Estrutura do repositório

```
.
├── backend/        API FastAPI (core, auth, models, schemas, services, routers, tests)
├── frontend/       App React/Vite (pages/enfermeiro, pages/admin, components, ...)
├── database/
│   ├── schema.sql       DDL do PostgreSQL (fonte da verdade do schema) — só para banco NOVO
│   ├── atualizacoes/    scripts aditivos/idempotentes p/ trazer banco EXISTENTE ao schema atual
│   └── migrations/      ALTERs T-SQL históricos (pré-migração ao PostgreSQL)
├── Iniciar/        scripts Windows: iniciar.bat / parar.bat, iniciar-https.bat (câmera na rede),
│                   liberar-rede.bat (firewall), gerar-certificado.bat (mkcert), processar-kits.bat
├── Documentacao/   Diagramas (ER) e mapa de telas
├── PROJETO_HOMECARE.md / PLANO_FASE1.md   Visão e plano (histórico)
└── .github/workflows/ci.yml               CI (pytest + PostgreSQL)
```

Documentação detalhada de cada parte: [`backend/README.md`](backend/README.md) e
[`frontend/README.md`](frontend/README.md). API interativa em `http://localhost:8000/docs`.

---

## Roadmap / próximas fases

**✅ Concluído**
- **Roadmap original (5 fases)** — banco/backend, motor de estoque + NF-e, PWA/scanner, pedidos/baixas, dashboard/kanban/alertas.
- **Cadastro de Estoque/Produto (Fases 1–4)** — Principal, Estoque do medicamento, Perdas, Movimentação.
- **Kit periódico do paciente** — itens + período; gera requisição agendada (agendador interno, online-ready).
- **Casa automática** — o almoxarifado satélite do paciente é criado no cadastro / 1ª requisição.
- **Fase D — Polimento de UX** — responsividade total do painel, header web + menu de usuário, busca Ctrl+K,
  sino/alertas com WebSocket unificado, botão de informação por tela, toast/skeleton/estado-vazio em todas as
  telas, cartões empilhados no mobile.
- **Confiabilidade de estoque e alertas** — FEFO nunca dispensa lote vencido (dois passes com cobertura
  mínima de validade vinda do kit/prescrição); lock de linha de saldo contra baixa concorrente; quarentena
  de lote vencido (bloqueio automático na farmácia via varredura diária, confirmação do enfermeiro na
  tela **Retirar vencidos** na casa); WebSocket de alertas com reconexão por backoff exponencial,
  heartbeat ping/pong e reconciliação periódica (indicador ao vivo/reconectando/offline).

**⏳ Pendente** (em ordem de prioridade)
- **Fase A — Deploy online (produção):** hospedagem sempre ativa, **HTTPS real** (domínio + Let's Encrypt),
  segredos de produção (`JWT_SECRET`), **banco gerenciado + backups**, front servido em origem única.
- **Fase B — Segurança & LGPD:** CORS restrito, rate limiting no login, política de senha; base legal/consentimento/
  retenção de dados de paciente. (E **ANVISA/SNGPC** se houver controlados.)
- **Fase C — Multi-tenant:** isolamento de dados por empresa de home care (hoje é monocliente).
- **Fase E — Funcionalidades:** **offline-first** no PWA do enfermeiro, push notifications, relatórios/BI,
  dashboard de kits, integrações (e-prescrição, ERP).
- **Fase F — Piloto real:** rodar com uma empresa pequena de home care, medir ROI e gerar estudo de caso.

> Prioridade recomendada: **A + B em paralelo com um piloto (F)**. Tecnicamente o produto está maduro;
> o gargalo agora é **produção, conformidade e validação de mercado**, não mais código de feature.
