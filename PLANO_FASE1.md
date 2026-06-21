# PLANO TÉCNICO — Fase 1: Fundação de Dados e Backend Core

> Documento de planejamento para revisão. Nenhum código foi escrito ainda.
> Escopo: Semanas 1–3 do roadmap (modelagem de dados + backend core + auth + CRUDs base).
> **Atualizado** após análise de `Documentacao/Diagramas de tela Acesso Administrativo.docx`.

---

## 1. Objetivo da Fase 1

Entregar a fundação sobre a qual todo o resto se apoia:

1. **Modelo de dados** relacional no SQL Server (estoques múltiplos, lotes, validades, movimentações, requisições).
2. **Backend FastAPI** estruturado e rodando.
3. **Autenticação JWT + RBAC** com os 3 perfis (Administrador, Farmacêutico, Enfermeiro/Cuidador).
4. **CRUDs base**: Usuários, Fornecedores, Pacientes (+ endereços, receitas, técnicos), Produtos (+ apoio), Locais.

**Fora de escopo nesta fase:** parser de NF-e funcional, motor FEFO, scanner, WebSockets, frontend. (Mas o modelo de dados já nasce preparado para eles.)

---

## 2. Modelo de Dados (decisão central da fase)

### 2.1 Princípio: estoque genérico multi-local

A farmácia central **e** cada casa de paciente são almoxarifados. Modelamos **um conceito único de `Local`** com tipo:

- `Local` tipo = `CENTRAL` → a farmácia
- `Local` tipo = `SATELITE` → uma casa de paciente (FK para `Paciente`)

Assim, "Requisição Farmácia → Casa" e "baixa por administração" usam a mesma mecânica de movimentação.

### 2.2 Dois fluxos de movimentação distintos (revelado pelo mapa de telas)

O documento de telas deixou claro que existem **dois fluxos separados**, não um só:

1. **Pedido de Compra** — `Fornecedor → Farmácia Central` (entrada de estoque). Pode originar de uma Entrada de Nota (com/sem XML).
2. **Requisição** — `Farmácia Central → Casa do Paciente` (satélite), com **máquina de estados** própria:

```
PEDIDO → ENVIADO → ENTREGUE → CONFIRMADO
                            └→ CONFIRMADO_COM_FALTA   (entrega parcial)
                  └──────────→ RECUSADO
```

`CONFIRMADO_COM_FALTA` = entrega parcial: a baixa de estoque reflete só o que foi efetivamente entregue/confirmado, **e dispara um alerta para a Coordenação** (ver regra em 2.6).

### 2.6 Regras de negócio confirmadas

- **Entrada de estoque:** pode ser **avulsa** (entrada direta), mas o fluxo recomendado/sugerido é originar de um **Pedido de Compra**. O Pedido de Compra **não é obrigatório**.
- **Alerta de falta:** quando uma Requisição é marcada `CONFIRMADO_COM_FALTA`, o sistema gera um **alerta para a Coordenação** (perfil Administrador/Farmacêutico). Na Fase 1 isso fica registrado no modelo (`Alerta`); a notificação em tempo real via WebSocket é da Fase 5.

### 2.3 Tabelas

**Núcleo / acesso**
| Tabela | Papel |
|---|---|
| `Usuario` | Login, senha (hash), perfil RBAC |
| `Local` | Almoxarifado: CENTRAL ou SATELITE (FK opcional p/ Paciente) |

**Cadastros base**
| Tabela | Papel |
|---|---|
| `Fornecedor` | Cadastro de fornecedores |
| `Paciente` | Dados do paciente |
| `Endereco` | Endereços do paciente (PRINCIPAL / ENTREGA) — 1:N |
| `PacienteTecnico` | Vínculo M:N Paciente ↔ Usuário (perfil Enfermeiro/Cuidador = "Técnico") |
| `Receita` | Prescrição do paciente |
| `ReceitaItem` | Itens da receita (produto, dose, frequência, período) |

**Produtos e apoio**
| Tabela | Papel |
|---|---|
| `Produto` | Medicamento/material, com EAN/GTIN |
| `Unidade` | Unidade de medida (cx, amp, mg, ml...) |
| `Fabricante` | Fabricante / marca |
| `Grupo` | Categoria de produto |
| `Subgrupo` | Subcategoria (FK para Grupo) |
| `Lote` | Lote de um produto, com data de validade |

**Estoque e movimentação**
| Tabela | Papel |
|---|---|
| `EstoqueSaldo` | Saldo atual: (Local, Lote) → quantidade |
| `Movimentacao` | Livro-razão imutável: entrada, saída, transferência, baixa, ajuste |
| `PedidoCompra` / `PedidoCompraItem` | Compra ao fornecedor (entrada na central) |
| `Requisicao` / `RequisicaoItem` | Requisição Central → Casa, com status (seção 2.2) |
| `Alerta` | Alertas para a Coordenação (ex.: confirmação com falta). WebSocket entra na Fase 5 |

### 2.4 `EstoqueSaldo` materializado vs. `Movimentacao`

- `Movimentacao` = **livro-razão imutável** (auditoria, rastreabilidade para recall — requisito clínico).
- `EstoqueSaldo` = **saldo materializado** por (Local, Lote), atualizado a cada movimentação, para leitura rápida no dashboard e no scanner.

### 2.5 Esboço de colunas principais

```sql
-- Acesso
Usuario(usuId PK, usuNome, usuEmail UNIQUE, usuSenhaHash, usuPerfil, usuAtivo, usuCriadoEm)
Local(locId PK, locNome, locTipo['CENTRAL'|'SATELITE'], locPacienteId FK NULL, locAtivo)

-- Paciente e relacionados
Paciente(pacId PK, pacNome, pacDocumento, pacPeriodoInicio, pacPeriodoFim, pacAtivo)
Endereco(endId PK, endPacienteId FK, endTipo['PRINCIPAL'|'ENTREGA'], endLogradouro, endNumero,
         endComplemento, endBairro, endCidade, endUf, endCep)
-- Período de trabalho = turno/horário que o profissional fica na casa do paciente
PacienteTecnico(ptcId PK, ptcPacienteId FK, ptcUsuarioId FK, ptcPeriodoInicio, ptcPeriodoFim,
                ptcHorario, UNIQUE(pacienteId,usuarioId))
-- Receita: por período (início/fim) OU permanente (recPermanente = 1, datas NULL)
Receita(recId PK, recPacienteId FK, recData, recPermanente BIT,
        recPeriodoInicio DATE NULL, recPeriodoFim DATE NULL, recObservacao, recAtivo)
ReceitaItem(rciId PK, rciReceitaId FK, rciProdutoId FK, rciDose, rciFrequencia, rciPeriodo)

-- Produto e apoio
Unidade(uniId PK, uniSigla, uniDescricao)
Fabricante(fabId PK, fabNome)
Grupo(gruId PK, gruNome)
Subgrupo(sgrId PK, sgrGrupoId FK, sgrNome)
Produto(proId PK, proNome, proEan UNIQUE NULL, proUnidadeId FK, proFabricanteId FK NULL,
        proSubgrupoId FK NULL, proTipo['MEDICAMENTO'|'MATERIAL'], proAtivo)
Lote(lotId PK, lotProdutoId FK, lotNumero, lotValidade DATE, lotFornecedorId FK NULL)

-- Fornecedor
Fornecedor(forId PK, forNome, forCnpj, forAtivo)

-- Estoque
EstoqueSaldo(estId PK, estLocalId FK, estLoteId FK, estQuantidade, UNIQUE(localId,loteId))
Movimentacao(movId PK, movTipo, movLoteId FK, movOrigemLocalId FK NULL,
             movDestinoLocalId FK NULL, movQuantidade, movUsuarioId FK, movDataHora, movObs)

-- Compra (Fornecedor -> Central)
PedidoCompra(pcoId PK, pcoFornecedorId FK, pcoData, pcoStatus, pcoUsuarioId FK)
PedidoCompraItem(pciId PK, pciPedidoCompraId FK, pciProdutoId FK, pciQuantidade, pciValor)

-- Requisição (Central -> Casa do Paciente) com máquina de estados
Requisicao(reqId PK, reqLocalDestinoId FK, reqPacienteId FK, reqStatus, reqNivelUrgencia,
           reqUsuarioSolicitanteId FK, reqDataSolicitacao, reqDataEnvio, reqDataEntrega)
RequisicaoItem(rqiId PK, rqiRequisicaoId FK, rqiLoteId FK, rqiQtdeSolicitada,
               rqiQtdeAtendida, rqiFalta AS (qtdeSolicitada - qtdeAtendida))

-- Alertas para a Coordenação (ex.: requisição confirmada com falta)
Alerta(aleId PK, aleTipo, aleRequisicaoId FK NULL, aleMensagem, aleLido BIT,
       aleDataHora, aleDestinoPerfil)
```

`movTipo` ∈ { `ENTRADA`, `SAIDA`, `TRANSFERENCIA`, `BAIXA`, `AJUSTE` }.
`reqStatus` ∈ { `PEDIDO`, `ENVIADO`, `ENTREGUE`, `CONFIRMADO`, `CONFIRMADO_COM_FALTA`, `RECUSADO` }.

---

## 3. Estrutura do Backend

```
backend/
├── main.py                  # Entrypoint FastAPI + montagem de routers
├── core/
│   ├── config.py            # Settings (Pydantic): conexão DB, segredo JWT
│   ├── database.py          # Engine SQLAlchemy + sessão
│   └── security.py          # Hash de senha, geração/validação JWT
├── auth/
│   ├── dependencies.py      # get_current_user, require_perfil(...)
│   └── router.py            # POST /login
├── models/                  # Modelos SQLAlchemy (tabelas da seção 2)
├── schemas/                 # Schemas Pydantic (entrada/saída da API)
├── routers/                 # usuarios, fornecedores, pacientes, produtos, locais, ...
├── services/                # Lógica de negócio (cresce na Fase 2)
└── requirements.txt
```

**Dependências:** `fastapi`, `uvicorn`, `sqlalchemy`, `pyodbc`, `pydantic-settings`, `python-jose[cryptography]`, `passlib[bcrypt]`.

---

## 4. Autenticação e RBAC

- **Login:** `POST /api/v1/auth/login` → email/senha → `access_token` JWT.
- O login **verifica o ambiente** do usuário (Administrativo vs Enfermeiro PWA) — conforme o mapa de telas, é o `usuPerfil` que decide para onde redirecionar.
- **Hash:** bcrypt (passlib). **JWT:** payload com `sub` (usuId) e `perfil`.
- **RBAC via dependency:** `require_perfil(...)`.

| Módulo | Admin | Farmacêutico | Enfermeiro |
|---|:---:|:---:|:---:|
| Usuários (CRUD) | ✅ | ❌ | ❌ |
| Fornecedores / Produtos / Apoio | ✅ | ✅ | 👁 |
| Pacientes / Endereços / Receitas | ✅ | ✅ | 👁 (dos seus pacientes) |
| Pedido de Compra | ✅ | ✅ | ❌ |
| Requisição (solicitar) | ✅ | ✅ | ✅ (cria) |

---

## 5. CRUDs da Fase 1 (rotas REST, prefixo `/api/v1/`)

Padrão: `GET /`, `GET /{id}`, `POST /`, `PUT /{id}`, `DELETE /{id}` (soft-delete via `Ativo`).

- `/usuarios`
- `/fornecedores`
- `/pacientes` (com sub-recursos `/{id}/enderecos`, `/{id}/receitas`, `/{id}/tecnicos`)
- `/produtos` (busca por EAN p/ scanner) + apoio: `/unidades`, `/fabricantes`, `/grupos`, `/subgrupos`
- `/locais` (filtro CENTRAL/SATELITE)

Documentação automática via Swagger em `/docs`.

> Os **fluxos** de Pedido de Compra, Requisição (máquina de estados), Entrada de Nota e Relatórios
> são estruturados no modelo agora, mas **implementados nas Fases 2–4**. A Fase 1 entrega o esqueleto + CRUDs base.

---

## 6. Entregáveis ao final da Fase 1

- [ ] `database/schema.sql` — DDL completo (todas as tabelas da seção 2) + seed mínimo (1 admin, 1 Local CENTRAL, unidades básicas).
- [ ] Backend FastAPI rodando localmente (`uvicorn main:app`).
- [ ] Login JWT funcional + proteção RBAC + verificação de ambiente.
- [ ] CRUDs base operacionais e testáveis via `/docs`.
- [ ] `README` de setup.

---

## 7. Decisões — status

| # | Decisão | Status |
|---|---|---|
| 1 | Modelo de estoque unificado (`Local` com tipo) | ✅ confirmado |
| 2 | `EstoqueSaldo` materializado | ✅ confirmado |
| 3 | ORM SQLAlchemy | ✅ confirmado |
| 4 | PK com prefixo de 3 letras (`usuId`, `proId`...) | adotado (padrão MaxManager) |
| 5 | Ambiente de banco (Docker vs existente) | adiado — schema compatível com SQL Server |
| 6 | "Técnico" = Enfermeiro/Cuidador (vínculo M:N) | ✅ definido |
| 7 | Receita modelada na Fase 1 | ✅ definido |
| 8 | Entrada de estoque avulsa permitida; Pedido de Compra sugerido (não obrigatório) | ✅ definido |
| 9 | `CONFIRMADO_COM_FALTA` gera alerta para a Coordenação | ✅ definido |
| 10 | Receita por período OU permanente | ✅ definido |
| 11 | "Período" do Enfermeiro = turno/horário de trabalho na casa do paciente | ✅ definido |

> Todas as decisões da Fase 1 estão resolvidas. Pronto para escrever o `database/schema.sql`.

---

## 8. Sequência de execução sugerida (quando aprovado)

1. `database/schema.sql` + diagrama → **você valida o modelo**.
2. Esqueleto FastAPI + `config`/`database`/`security`.
3. Auth (login + JWT + RBAC + verificação de ambiente).
4. CRUDs base (um a um, testando no `/docs`).
5. README de setup → fecha a Fase 1.
