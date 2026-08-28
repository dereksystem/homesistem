# PROJETO HOMECARE — Sistema de Gestão de Medicamentos e Estoque

> **Status:** este é o documento de **visão original**. O roadmap das 5 fases abaixo já foi
> **implementado** (backend FastAPI + frontend PWA contra PostgreSQL), além de: **redesign de
> interface** (design system, tema claro/escuro), **cadastro de paciente completo** (endereço,
> escala de plantão, prescrições, perdas, **Kit periódico**), módulo de **Estoque/Produto** (Fases 1–4),
> **Casa automática** do paciente, e a **Fase D de polimento de UX** (painel responsivo, navegação
> unificada + Ctrl+K, alertas via WebSocket único, toast/skeleton/cartões no mobile).
>
> **Próximas fases (pendentes):** A — deploy online · B — segurança & LGPD · C — multi-tenant ·
> E — funcionalidades (offline-first, push, BI) · F — piloto. Detalhes na seção **Roadmap** do
> `README.md`. Para o estado atual e como rodar, veja `README.md`, `backend/README.md` e `frontend/README.md`.

## Visão Geral

Sistema Web Responsivo (PWA) voltado para serviços de **Home Care**, integrando a farmácia central com os estoques nas casas dos pacientes. O sistema conecta enfermeiros em campo (via celular) com a equipe da farmácia (via desktop) em tempo real.

---

## Problema que Resolve

- Farmácia central sem visibilidade do estoque nas casas dos pacientes
- Enfermeiros perdendo tempo com anotações manuais
- Digitação manual de notas fiscais (lenta e sujeita a erros)
- Medicamentos vencendo por falta de controle de validade (FEFO)
- Falta de comunicação rápida em situações de urgência

---

## Stack Tecnológico

| Camada | Tecnologia | Justificativa |
|---|---|---|
| **Banco de Dados** | PostgreSQL | Robusto, transações críticas, integridade relacional, sem custo de licença |
| **Backend / API** | Python + FastAPI | Excelente para parse de XML (NF-e), JWT, automações |
| **Frontend** | React.js + Tailwind CSS | Mobile-First, componentes reutilizáveis, PWA |
| **Alertas em Tempo Real** | WebSockets (nativo FastAPI) | Notificações instantâneas sem recarregar a página |
| **Scanner de Câmera** | ZXing ou Html5-QRCode (JS) | Leitura de código de barras direto pelo navegador |
| **Empacotamento** | PWA (Progressive Web App) | Funciona como app no celular sem precisar de loja |

---

## Módulos do Sistema

### A. Módulo de Segurança e Acesso
- Autenticação via e-mail/senha com **tokens JWT**
- **Controle de Permissões (RBAC):**
  - **Administrador** — gerencia usuários, configurações e todos os módulos
  - **Farmacêutico** — aprova pedidos, movimenta estoque, importa NF-e
  - **Enfermeiro/Cuidador** — solicita itens, registra administração de medicamentos via scanner

### B. Módulo de Cadastros Base (CRUDs)
- Cadastro de **Usuários** (com vínculo de perfil RBAC)
- Cadastro de **Fornecedores**
- Cadastro de **Pacientes**
- Cadastro de **Casas dos Pacientes** → tratadas no banco como **Almoxarifados Satélites**
- Cadastro de **Produtos** (Medicamentos e Materiais) com vínculo de código de barras (EAN/GTIN)

### C. Módulo de Gestão de Estoque
- **Entrada via XML de NF-e:** Parse automático em Python, cadastra itens, lotes e validades
- **Entrada Manual:** Ajuste de inventário
- **Motor FEFO** (First Expire, First Out): sistema alerta e prioriza lotes mais antigos
- **Rastreamento de Lotes:** essencial para recall de materiais hospitalares
- **Transferência de Estoque:** da Farmácia Central para a Casa do Paciente (Satélite)
- **Controle de Validade Visual:** itens próximos do vencimento destacados em vermelho

### D. Módulo de Operação Mobile (Enfermeiro)
- **Scanner pela Câmera do Celular:** enfermeiro bipa o código de barras do medicamento, sistema retorna nome, lote e validade para confirmação
- **Carrinho de Solicitação:** adiciona itens manualmente ou via scanner e envia pedido
- **Nível de Urgência:** Padrão / Rápido / Emergência
- **Histórico do Paciente:** registros de administração de medicamentos

### E. Módulo de Painel da Farmácia (Desktop)
- **Dashboard:** Cards de resumo (Itens na Farmácia / Em Trânsito / Nas Casas)
- **Painel Kanban:** colunas — Novos Pedidos → Em Separação → Em Trânsito → Entregues
- **Alertas FEFO:** lista de medicamentos com validade próxima
- **Importação de XML:** área de drag-and-drop para arquivo .xml da NF-e
- **Gestão de Estoque Satélite:** visão por paciente (produto, lote, quantidade, última baixa)
- **Alertas em Tempo Real:** notificações de urgência via WebSockets

---

## Roadmap de Desenvolvimento (5 Fases)

### Fase 1 — Fundação de Dados e Backend Core (Semanas 1–3)
- Modelagem do banco de dados relacional no PostgreSQL
- Tabelas: produtos, código de barras, lotes, múltiplos estoques, histórico de movimentação
- APIs de login e cadastros básicos (Pacientes, Fornecedores, Produtos)

### Fase 2 — Motor de Estoque e Importação de XML (Semanas 4–6)
- Rotina Python de importação e parse de XML da NF-e
- Lógica de movimentação de estoque (entrada, saída, transferências)
- Controle de validade com regra FEFO

### Fase 3 — Frontend PWA e Scanner de Câmera (Semanas 7–9)
- Criação das telas Mobile-First no React
- Implementação da biblioteca de leitura de código de barras via câmera
- Conexão do scanner com a base de dados (bipou → resposta em milissegundos)

### Fase 4 — Sistema de Pedidos e Baixas (Semanas 10–12)
- Fluxo de pedidos pelo celular do enfermeiro (manual ou via scanner)
- Rotina de baixa de estoque ao confirmar administração de medicamento

### Fase 5 — Dashboard, Kanban e Alertas (Semanas 13–15)
- Painel da farmácia no desktop
- WebSockets para alertas de urgência em tempo real
- Testes de estresse (uso simultâneo de enfermeiros + farmácia)

---

## Mapa de Navegação do Sistema

```
[ LOGIN ]
    |
    +-- RBAC --+
    |           |
[ENFERMEIRO]  [FARMÁCIA / ADMIN]
(Mobile PWA)  (Desktop)
    |           |
    +-> Home / Pacientes        +-> Dashboard
    +-> Câmera (Scanner EAN)    +-> Kanban de Pedidos
    +-> Carrinho de Pedidos     +-> Importar XML (NF-e)
    +-> Histórico do Paciente   +-> Estoque por Paciente
                                +-> Cadastros (CRUD)
                                +-> Configurações / Usuários
```

---

## Diferenciais do Sistema

1. **Scanner pela Câmera do Celular** — sem hardware adicional, zero erros de digitação de lote
2. **Entrada via XML de NF-e** — importação de notas fiscais em segundos
3. **Motor FEFO** — elimina desperdício por medicamentos vencidos
4. **Estoques Satélites** — visibilidade total de tudo que está em cada casa de paciente
5. **Alertas em Tempo Real** — urgências chegam instantaneamente para a farmácia via WebSocket

---

## Retorno sobre Investimento (ROI)

- **Redução de Custos:** menos medicamentos descartados por validade vencida
- **Produtividade:** enfermeiros e farmacêuticos com menos burocracia
- **Segurança Clínica:** rastreabilidade completa de lotes (recall, compliance)
- **Velocidade:** pedidos de urgência tratados em segundos, não em ligações telefônicas
