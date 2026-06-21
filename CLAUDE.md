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

- **Banco de Dados:** SQL Server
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

## Próximos Passos (Fase 1 ativa)

- [ ] Criar schema do banco de dados (`database/schema.sql`)
- [ ] Configurar projeto FastAPI com estrutura de pastas
- [ ] Implementar autenticação JWT com RBAC
- [ ] CRUDs de Pacientes, Fornecedores e Produtos
- [ ] Parser de XML de NF-e (`utils/nfe_parser.py`)
