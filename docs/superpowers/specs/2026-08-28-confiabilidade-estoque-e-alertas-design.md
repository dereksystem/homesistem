# Confiabilidade de estoque e alertas — design

> Data: 2026-08-28 · Status: aprovado para planejamento
> Escopo: itens 1, 2 e 3 do backlog de melhorias. As Fases A (deploy), B (segurança/LGPD)
> e C (multi-tenant) seguem pausadas e não são tocadas aqui.

## 1. Problema

Três defeitos de confiabilidade. Os dois primeiros foram confirmados por execução, não por
leitura de código.

### 1.1 O motor FEFO dispensa lote vencido

Sonda com dois lotes do mesmo produto — um vencido há 60 dias, outro válido por 365:

```
Solicitado 10 un. Atendido: 10.000
  -> consumiu lote L-VENCIDO (validade 2026-06-29) [VENCIDO] qtde 10.000
```

`_lotes_fefo` (`backend/services/estoque_service.py:163`) ordena por `lotValidade ASC` e nunca
compara com a data de hoje. O lote vencido é, por definição, o que vence primeiro — logo o FEFO
o prioriza. Não existe nenhuma checagem de validade que bloqueie dispensação em todo o backend;
as que existem apenas calculam `diasParaVencer` para exibição.

Alcance: atinge separação de requisição, baixa por administração na casa do paciente e registro
de perda, porque os três passam por `saida_fefo`.

### 1.2 Baixas simultâneas produzem estoque fantasma

Sonda com saldo 10 e duas baixas concorrentes de 8:

```
  farmaceutico-1: baixou 8 -> COMMIT OK
  farmaceutico-2: baixou 8 -> COMMIT OK
Saldo final no banco: 2.000
```

`_ajustar_saldo` faz SELECT, calcula em Python e grava valor absoluto, sem lock de linha. Não há
nenhum `with_for_update()` no projeto. A segunda transação sobrescreve a primeira.

O agravante é a divergência entre as duas fontes de verdade: o livro-razão `Movimentacao` registrou
as duas saídas (16 unidades), o `EstoqueSaldo` caiu apenas 8. É exatamente o par que sustenta a
rastreabilidade de lote para recall. O `CHECK (estQuantidade >= 0)` do banco impede saldo negativo,
mas não impede a baixa perdida.

### 1.3 O WebSocket de alertas não reconecta

`frontend/src/alerts/AlertsContext.jsx` faz `ws.onclose = () => setAoVivo(false)` e para aí: sem
retry, sem backoff, sem heartbeat, sem re-fetch ao voltar. Qualquer oscilação de rede, suspensão
da máquina ou timeout de proxy ocioso mata a conexão até alguém recarregar a página. A tela fica
calma e as emergências não chegam — falha silenciosa no diferencial central do produto.

O Painel de requisições não sofre disso porque faz polling com `setInterval`
(`frontend/src/pages/admin/Kanban.jsx:78`). O sino e o dashboard não têm essa rede.

## 2. Decisões

| Questão | Decisão |
|---|---|
| Destino do lote vencido | Bloquear no FEFO **e** mover para quarentena rastreada |
| Alcance da quarentena | Farmácia: automática. Casa do paciente: só após confirmação do enfermeiro |
| Prazo mínimo de validade | Sim, atrelado ao período do kit/requisição |
| Sem lote que cubra o período | Envia o de maior validade **e** gera alerta. Não recusa |

A quarentena é um `Local`, não um status de lote. Uma transferência para lá já nasce com usuário,
data, lote e quantidade no livro-razão — que é a rastreabilidade pedida — e aparece sozinha na aba
Movimentação do produto, sem código de relatório novo.

## 3. Modelo de dados

Mudanças no `database/schema.sql`, todas aditivas. O `schema.sql` é a fonte da verdade; os modelos
SQLAlchemy acompanham.

| Alvo | Mudança |
|---|---|
| `CK_Local_Tipo` | aceita `'BLOQUEIO'` além de `'CENTRAL'` e `'SATELITE'` |
| `CK_Local_PacienteId` | `'BLOQUEIO'` exige `locPacienteId IS NULL`, como `'CENTRAL'` |
| `CK_Movimentacao_Tipo` | aceita `'BLOQUEIO'` (cabe em `VARCHAR(15)`) |
| `Requisicao` | nova coluna `reqCoberturaDias INT NULL` |
| seed | um `Local` global `('Quarentena', 'BLOQUEIO', NULL)` |

`TipoMovimentacao` ganha `BLOQUEIO = "BLOQUEIO"`.

A quarentena é **global**, não uma por origem: `movOrigemLocalId` já preserva de onde cada lote
veio, então `saldo_por_local(quarentena)` é o relatório de descarte completo com procedência.

`reqCoberturaDias` guarda um inteiro em vez de um `reqKitId` porque é o dado que a regra consome,
sobrevive à edição ou exclusão do kit depois, e serve igualmente para requisições de prescrição.

## 4. Regra de disponibilidade

`_lotes_fefo(db, local_id, produto_id, validade_minima: date | None = None)`.

**Bloqueio universal.** `lotValidade >= hoje` sempre, em separação, administração e perda. Sem
override — foi a política escolhida.

**Dois passes quando há `validade_minima`:**

1. Lotes com `lotValidade >= validade_minima`, ordenados por validade ascendente.
2. Se o passe 1 não cobriu, cai para os demais lotes válidos e sinaliza validade curta.

O motivo de dois passes e não um filtro rígido: FEFO puro manda usar o que vence antes, a regra de
cobertura empurra para o que vence depois. Um filtro único resolveria o conflito deixando o estoque
de validade curta apodrecer até virar quarentena — o oposto do propósito do FEFO. Com dois passes o
lote curto não vai para um kit mensal, mas continua sendo o primeiro a sair em requisições curtas e
no consumo da própria farmácia.

**Origem da cobertura:**

| Origem da requisição | `reqCoberturaDias` |
|---|---|
| Kit periódico | `kitIntervaloDias` |
| Prescrição com período | `recPeriodoFim - hoje`, em dias |
| Prescrição permanente (`recPermanente`) | `NULL` — não há horizonte definido, então não há o que cobrir |
| Pedido avulso do enfermeiro | `NULL` — só bloqueio de vencido |
| Baixa por administração / perda | não se aplica, consumo imediato |

**Validade curta.** Quando o passe 2 é acionado, o item é despachado e nasce um alerta
`ENVIO_VALIDADE_CURTA` com paciente, produto e quantos dias faltaram para a cobertura. Recusar
seria clinicamente pior: deixaria o paciente sem medicamento havendo estoque válido.

## 5. Quarentena

**Farmácia — automática.** Uma varredura diária no agendador que já roda no `lifespan` do
`backend/main.py`, junto do processamento de kits; sem infraestrutura nova. Localiza lotes vencidos
com saldo > 0 no local `CENTRAL` e emite um `BLOQUEIO` Central → Quarentena por lote, gerando
alerta `LOTE_VENCIDO_BLOQUEADO`.

**Casa — por confirmação.** A varredura **não** move saldo de satélite: apenas emite
`VENCIDO_NA_CASA`. O saldo continua na casa enquanto o remédio estiver fisicamente lá, o que é a
representação honesta. O enfermeiro abre a tela nova, marca os itens que separou e confirma; só
então sai o `BLOQUEIO` Casa → Quarentena.

**Sem alerta repetido.** A varredura roda todo dia e o vencido continua na casa até alguém agir,
então emitir cego geraria um alerta idêntico por dia até o enfermeiro passar. Regra: só emite
`VENCIDO_NA_CASA` para um paciente se não houver alerta desse tipo **não lido** para ele. O mesmo
vale para `LOTE_VENCIDO_BLOQUEADO`, embora lá o problema seja menor porque a movimentação zera o
saldo de origem e o lote não reaparece na varredura seguinte.

**Validação da confirmação.** A quantidade confirmada pelo enfermeiro nunca pode exceder o saldo
daquele lote na casa, e o lote precisa estar de fato vencido — as duas checagens no serviço, não
só na tela.

### Endpoints

| Método | Rota | Uso |
|---|---|---|
| `GET` | `/api/v1/estoque/vencidos?local_id=` | lotes vencidos com saldo no local |
| `POST` | `/api/v1/estoque/quarentena` | confirma o bloqueio: `{local_origem_id, itens:[{lote_id, quantidade}], obs}` |
| `GET` | `/api/v1/estoque/quarentena` | saldo da quarentena com procedência (relatório de descarte) |

O enfermeiro acessa os dois primeiros restrito à casa do paciente a que está vinculado, pelo RBAC
por paciente que já existe.

## 6. Concorrência

`_lotes_fefo` passa a usar `.with_for_update(of=EstoqueSaldo)`. A forma com `of` é necessária: a
query tem JOIN com `Lote` e sem ela o PostgreSQL travaria linhas das duas tabelas sem motivo.
`_ajustar_saldo`, quando chamado direto por lote (entrada, ajuste), trava seu próprio SELECT.

**Criação concorrente de saldo.** Dois INSERT simultâneos do mesmo par colidem na `UQ_EstoqueSaldo`.
Tratamento: `begin_nested()` e, em `IntegrityError`, desfaz o savepoint e relê com lock.

**Deadlock.** A ordenação por validade é determinística dentro de um produto, então duas separações
do mesmo produto não deadlockam. Requisições multi-produto que tomem produtos em ordens diferentes
ainda podem, então `separar` passa a iterar os itens ordenados por `rqiProdutoId`. Isso fecha o caso
realista; o restante o PostgreSQL detecta e aborta uma das transações, que chega ao usuário como
separação falha para repetir.

## 7. WebSocket de alertas

Três camadas no `AlertsContext`, cada uma cobrindo uma falha distinta:

- **Backoff exponencial** — 1s dobrando até 30s, com jitter, zerado ao abrir. Cobre a queda que o
  `onclose` detecta.
- **Ping/pong** — cliente envia `"ping"` a cada 25s; `backend/routers/ws.py` responde `"pong"`
  (hoje já lê e ignora as mensagens do cliente, então é uma linha). Sem pong dentro da janela, o
  cliente fecha e reconecta. Isto cobre o TCP half-open, em que o socket parece aberto, nada chega
  e o `onclose` nunca dispara — caso que o backoff sozinho não resolve.
- **Reconciliação** — re-fetch de `/alertas?apenas_nao_lidos=true` a cada 60s e imediatamente ao
  reconectar, para não perder o que nasceu durante a janela fora do ar.

`aoVivo` passa a ter três estados — ao vivo, reconectando, offline — em vez de dois.

## 8. Alertas novos

`aleTipo` é `VARCHAR(30)` sem CHECK, então os três cabem sem mudança de schema:

| Tipo | Quando | Destino |
|---|---|---|
| `LOTE_VENCIDO_BLOQUEADO` | varredura move lote da farmácia para quarentena | Coordenação |
| `VENCIDO_NA_CASA` | varredura encontra vencido em satélite | Coordenação + casa do paciente |
| `ENVIO_VALIDADE_CURTA` | item despachado sem cobrir o período | Coordenação |

## 9. Frontend

- Nova tela `frontend/src/pages/enfermeiro/RetirarVencidos.jsx`, modelada na `RegistrarPerda.jsx`
  existente: lista os vencidos da casa, seleção múltipla, confirmação.
- Rota em `App.jsx` e item no drawer do `EnfermeiroLayout`.
- Entrada correspondente em `frontend/src/pageInfo.js` — convenção registrada no `CLAUDE.md`:
  toda tela criada atualiza esse arquivo para a descrição não ficar desatualizada.
- `AlertsContext.jsx` reescrito conforme a seção 7.

## 10. Testes

Os dois defeitos entram primeiro como regressão, a partir das sondas que já os reproduzem.

| Teste | Verifica |
|---|---|
| FEFO com vencido + válido | consome o válido |
| FEFO só com vencido | vira falta; nunca dispensa |
| Duas sessões baixando 8 de saldo 10 | uma passa, outra é recusada; saldo 2 e livro-razão batendo |
| Kit de 30 dias, lotes de 10 e 60 dias | escolhe o de 60 |
| Kit de 30 dias, só lote de 10 dias | envia e gera `ENVIO_VALIDADE_CURTA` |
| Varredura de vencidos | move `CENTRAL`, **não** move `SATELITE` |
| Confirmação do enfermeiro | move a casa para quarentena |
| Hook de alertas | backoff, pong e reconciliação |

Projeção: de 64 para cerca de 78 testes, elevando a cobertura de `estoque_service` acima dos 87%
atuais. `pytest-cov` entra no `requirements-dev.txt` (foi usado na auditoria e não estava listado).

## 11. Fases

| Fase | Conteúdo | Depende de | Peso |
|---|---|---|---|
| 1 | Schema, enum, lock de saldo, bloqueio de vencido no FEFO + regressões | — | maior |
| 2 | Cobertura por período, `reqCoberturaDias`, alerta de validade curta | 1 | média |
| 3 | Varredura, endpoints de quarentena, tela do enfermeiro | 1 | média |
| 4 | Reconexão do WebSocket | — | menor |

As fases 2 e 3 dependem da 1 porque consomem o schema e o `_lotes_fefo` que ela entrega, mas são
independentes entre si e podem ir em qualquer ordem. A fase 4 é frontend puro e não toca em nada
das outras — pode ser feita a qualquer momento, inclusive primeiro.

## 12. Fora de escopo

- Descarte definitivo do que está em quarentena — o material fica registrado lá; baixa física é
  processo à parte.
- Token JWT na query string do WebSocket. É correção de Fase B, pausada, embora more no mesmo
  arquivo da fase 4.
- Itens 4 a 9 do backlog: code splitting, cobertura dos routers CRUD, acessibilidade, quebra do
  `routers/pacientes.py`, N+1 da escala em lote e atualização de dependências.
