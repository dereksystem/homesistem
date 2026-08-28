# Confiabilidade de Estoque e Alertas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Impedir que o sistema dispense medicamento vencido, que baixas simultâneas percam quantidade, e que alertas de emergência sumam quando o WebSocket cai.

**Architecture:** O motor FEFO em `backend/services/estoque_service.py` passa a filtrar lotes vencidos e a travar as linhas de saldo com `SELECT ... FOR UPDATE`. Lotes vencidos vão para um `Local` de quarentena por movimentação rastreada — automática na farmácia, confirmada pelo enfermeiro nas casas. No frontend, o contexto de alertas ganha reconexão com backoff, ping/pong e reconciliação periódica.

**Tech Stack:** Python 3.14 · FastAPI · SQLAlchemy 2 (psycopg 3) · PostgreSQL 16 · pytest · React 18 + Vite

**Spec:** `docs/superpowers/specs/2026-08-28-confiabilidade-estoque-e-alertas-design.md`

## Global Constraints

- `database/schema.sql` é a fonte da verdade do modelo. Toda mudança de schema entra lá **e** no modelo SQLAlchemy correspondente. As migrations em `database/migrations/` são históricas (pré-PostgreSQL) e **não** devem ser estendidas.
- Identificadores SQL sempre entre aspas duplas (`"Local"`, `"locTipo"`) — o ORM gera case misto e sem aspas o PostgreSQL rebaixa para minúsculas.
- Backend: snake_case, type hints em todas as funções, docstrings em português.
- Frontend: componentes em PascalCase, hooks em camelCase, comentários em português.
- Rotas REST sempre sob o prefixo `/api/v1/`.
- Ao criar uma tela nova, atualizar a entrada correspondente em `frontend/src/pageInfo.js` (convenção registrada no `CLAUDE.md`).
- Rodar os testes a partir de `backend/` com `python -m pytest`. O conftest cria e derruba o banco `homecare_test` sozinho.
- O chamador (router) é responsável pelo commit/rollback; os serviços de estoque nunca commitam.

---

### Task 1: Modelo de dados da quarentena

**Files:**
- Modify: `database/schema.sql` (constraints de `Local` e `Movimentacao`, coluna em `Requisicao`, seed)
- Modify: `backend/models/enums.py`
- Modify: `backend/models/requisicao.py`
- Modify: `backend/services/estoque_service.py` (helper `local_quarentena`)
- Test: `backend/tests/test_estoque.py`

**Interfaces:**
- Consumes: nada (primeira task)
- Produces: `TipoMovimentacao.BLOQUEIO`; `Requisicao.reqCoberturaDias: int | None`; `estoque_service.local_quarentena(db: Session) -> Local`

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/test_estoque.py`:

```python
def test_local_de_quarentena_existe_no_seed(client, admin):
    """O schema deve semear um único Local global de quarentena."""
    locais = client.get("/api/v1/locais", headers=admin, params={"tipo": "BLOQUEIO"}).json()
    assert len(locais) == 1
    assert locais[0]["locNome"] == "Quarentena"
    assert locais[0]["locPacienteId"] is None
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `python -m pytest tests/test_estoque.py::test_local_de_quarentena_existe_no_seed -v`
Expected: FAIL — a lista vem vazia, `len(locais) == 0`.

- [ ] **Step 3: Alterar as constraints no `database/schema.sql`**

Na tabela `"Local"`, substituir as duas constraints existentes:

```sql
    CONSTRAINT "CK_Local_Tipo"     CHECK ("locTipo" IN ('CENTRAL','SATELITE','BLOQUEIO')),
    CONSTRAINT "CK_Local_PacienteId" CHECK (
        ("locTipo" = 'SATELITE' AND "locPacienteId" IS NOT NULL) OR
        ("locTipo" IN ('CENTRAL','BLOQUEIO') AND "locPacienteId" IS NULL)
    ),
```

Na tabela `"Movimentacao"`:

```sql
    CONSTRAINT "CK_Movimentacao_Tipo" CHECK ("movTipo" IN ('ENTRADA','SAIDA','TRANSFERENCIA','BAIXA','AJUSTE','PERDA','BLOQUEIO')),
```

Na tabela `"Requisicao"`, acrescentar a coluna depois de `"reqNivelUrgencia"`:

```sql
    "reqCoberturaDias" INT NULL,   -- dias que o envio precisa cobrir; NULL = sem exigência
```

Na seção de seed, logo após o INSERT do Local central:

```sql
INSERT INTO "Local" ("locNome", "locTipo", "locPacienteId")
VALUES ('Quarentena', 'BLOQUEIO', NULL);
```

- [ ] **Step 4: Acrescentar o enum em `backend/models/enums.py`**

Na classe `TipoMovimentacao`, após `PERDA`:

```python
    BLOQUEIO = "BLOQUEIO"  # lote vencido movido para a quarentena
```

- [ ] **Step 5: Acrescentar a coluna em `backend/models/requisicao.py`**

Na classe `Requisicao`, após `reqNivelUrgencia`:

```python
    reqCoberturaDias = Column(Integer, nullable=True)  # dias que o envio precisa cobrir
```

- [ ] **Step 6: Acrescentar o helper em `backend/services/estoque_service.py`**

Junto das outras consultas de local, após `local_satelite_do_paciente`:

```python
def local_quarentena(db: Session) -> Local:
    """Retorna o almoxarifado global de quarentena (lotes vencidos bloqueados)."""
    local = (
        db.query(Local)
        .filter(Local.locTipo == "BLOQUEIO", Local.locAtivo == True)  # noqa: E712
        .first()
    )
    if local is None:
        raise EstoqueError("Local de quarentena não encontrado. Verifique o seed do schema.")
    return local
```

- [ ] **Step 7: Rodar e confirmar que passa**

Run: `python -m pytest tests/test_estoque.py::test_local_de_quarentena_existe_no_seed -v`
Expected: PASS

- [ ] **Step 8: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 65 passed. O banco de teste é recriado do `schema.sql` a cada sessão, então a coluna e as constraints novas entram sozinhas.

- [ ] **Step 9: Commit**

```bash
git add database/schema.sql backend/models/enums.py backend/models/requisicao.py backend/services/estoque_service.py backend/tests/test_estoque.py
git commit -m "feat(estoque): modelo de dados da quarentena de lotes vencidos"
```

---

### Task 2: Lock de linha no saldo

**Files:**
- Modify: `backend/services/estoque_service.py` (`_ajustar_saldo`, `_lotes_fefo`)
- Modify: `backend/services/requisicao_service.py` (ordenação dos itens em `separar`)
- Test: `backend/tests/test_estoque.py`

**Interfaces:**
- Consumes: nada da Task 1
- Produces: garantia de que `saida_fefo` e `_ajustar_saldo` serializam por linha de `EstoqueSaldo`

- [ ] **Step 1: Escrever o teste de concorrência que falha**

Em `backend/tests/test_estoque.py`. Este teste usa duas sessões reais em threads — não dá para usar o `client`, porque a corrida acontece no nível da transação:

```python
import threading
import time

import pytest

from core.database import SessionLocal
from models.enums import TipoMovimentacao
from models.estoque import EstoqueSaldo
from services import estoque_service
from services.estoque_service import EstoqueError


def test_baixas_concorrentes_nao_perdem_quantidade(client, admin, criar):
    """Duas baixas de 8 sobre saldo 10: uma passa, a outra é recusada."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Morfina 10mg")
    lote = criar.lote(produto, "L1", str(date.today() + timedelta(days=365)))
    criar.entrada(lote, 10)

    lock_adquirido = threading.Event()
    recusas = []

    def primeiro():
        s = SessionLocal()
        try:
            estoque_service.saida_fefo(
                s, produto_id=produto, local_origem_id=1, quantidade=8,
                usuario_id=1, tipo=TipoMovimentacao.BAIXA,
            )
            lock_adquirido.set()   # já travou as linhas; ainda não commitou
            time.sleep(0.3)        # segura o lock enquanto o segundo tenta
            s.commit()
        finally:
            s.close()

    def segundo():
        lock_adquirido.wait(timeout=5)
        s = SessionLocal()
        try:
            estoque_service.saida_fefo(   # bloqueia no lock; ao liberar, vê saldo 2
                s, produto_id=produto, local_origem_id=1, quantidade=8,
                usuario_id=1, tipo=TipoMovimentacao.BAIXA,
            )
            s.commit()
        except EstoqueError as e:
            recusas.append(str(e))
            s.rollback()
        finally:
            s.close()

    threads = [threading.Thread(target=primeiro), threading.Thread(target=segundo)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=15)

    assert len(recusas) == 1, f"a segunda baixa deveria ser recusada, veio: {recusas}"

    s = SessionLocal()
    saldo = s.query(EstoqueSaldo).filter(EstoqueSaldo.estLocalId == 1).first()
    assert float(saldo.estQuantidade) == 2.0
    s.close()
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `python -m pytest tests/test_estoque.py::test_baixas_concorrentes_nao_perdem_quantidade -v`
Expected: FAIL em `assert len(recusas) == 1` — sem lock, as duas baixas passam e `recusas` fica vazia.

- [ ] **Step 3: Travar as linhas em `_lotes_fefo`**

Em `backend/services/estoque_service.py`, acrescentar `.with_for_update(of=EstoqueSaldo)` antes do `.all()`:

```python
def _lotes_fefo(db: Session, local_id: int, produto_id: int):
    """Lotes de um produto com saldo no local, ordenados por validade mais próxima.

    As linhas de saldo são travadas (FOR UPDATE) para que duas separações
    simultâneas não leiam o mesmo saldo e uma sobrescreva a baixa da outra.
    O `of=` restringe o lock a EstoqueSaldo — sem ele o JOIN travaria Lote junto.
    """
    return (
        db.query(EstoqueSaldo, Lote)
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .filter(
            EstoqueSaldo.estLocalId == local_id,
            Lote.lotProdutoId == produto_id,
            EstoqueSaldo.estQuantidade > 0,
        )
        .order_by(Lote.lotValidade.asc(), Lote.lotId.asc())
        .with_for_update(of=EstoqueSaldo)
        .all()
    )
```

- [ ] **Step 4: Travar o SELECT de `_ajustar_saldo` e tratar a corrida de criação**

Substituir o início de `_ajustar_saldo`:

```python
def _ajustar_saldo(db: Session, local_id: int, lote_id: int, delta: Decimal) -> EstoqueSaldo:
    """Aplica `delta` (positivo ou negativo) ao saldo de (local, lote).

    O SELECT trava a linha para serializar ajustes concorrentes do mesmo saldo.
    """
    saldo = (
        db.query(EstoqueSaldo)
        .filter(EstoqueSaldo.estLoteId == lote_id, EstoqueSaldo.estLocalId == local_id)
        .with_for_update()
        .first()
    )
    if saldo is None:
        if delta < 0:
            raise EstoqueError("Não há saldo deste lote no local de origem.")
        # Duas entradas simultâneas do mesmo par colidem na UQ_EstoqueSaldo:
        # desfaz só o savepoint e relê a linha que o outro acabou de criar.
        try:
            with db.begin_nested():
                saldo = EstoqueSaldo(
                    estLocalId=local_id, estLoteId=lote_id, estQuantidade=Decimal("0")
                )
                db.add(saldo)
                db.flush()
        except IntegrityError:
            saldo = (
                db.query(EstoqueSaldo)
                .filter(EstoqueSaldo.estLoteId == lote_id, EstoqueSaldo.estLocalId == local_id)
                .with_for_update()
                .first()
            )
```

Acrescentar o import no topo do arquivo:

```python
from sqlalchemy.exc import IntegrityError
```

- [ ] **Step 5: Ordenar os itens em `separar` para evitar deadlock**

Em `backend/services/requisicao_service.py`, na função `separar`, trocar `for item in req.itens:` por:

```python
    # Ordem determinística por produto: duas requisições com produtos em comum
    # tomam os locks na mesma sequência e não se enroscam em deadlock.
    for item in sorted(req.itens, key=lambda i: i.rqiProdutoId):
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `python -m pytest tests/test_estoque.py::test_baixas_concorrentes_nao_perdem_quantidade -v`
Expected: PASS. A segunda thread bloqueia no `FOR UPDATE`, e quando a primeira commita ela relê o saldo já em 2 (comportamento do READ COMMITTED do PostgreSQL para linhas travadas) e levanta `EstoqueError`.

- [ ] **Step 7: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 66 passed.

- [ ] **Step 8: Commit**

```bash
git add backend/services/estoque_service.py backend/services/requisicao_service.py backend/tests/test_estoque.py
git commit -m "fix(estoque): trava linhas de saldo para nao perder baixa concorrente"
```

---

### Task 3: Bloqueio de lote vencido no FEFO

**Files:**
- Modify: `backend/services/estoque_service.py` (`_lotes_fefo`)
- Test: `backend/tests/test_estoque.py`

**Interfaces:**
- Consumes: `_lotes_fefo` já travado (Task 2)
- Produces: garantia de que nenhum caminho de saída consome lote com `lotValidade < hoje`

- [ ] **Step 1: Escrever os dois testes que falham**

```python
def test_fefo_ignora_lote_vencido(client, admin, criar):
    """Havendo lote válido, o vencido nunca é consumido — mesmo vencendo antes."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Dipirona 500mg")
    vencido = criar.lote(produto, "L-VENCIDO", str(date.today() - timedelta(days=60)))
    valido = criar.lote(produto, "L-VALIDO", str(date.today() + timedelta(days=365)))
    criar.entrada(vencido, 100)
    criar.entrada(valido, 100)

    r = client.post("/api/v1/estoque/saida-fefo", headers=admin,
                    json={"produto_id": produto, "local_origem_id": 1, "quantidade": 10})
    assert r.status_code == 201
    lotes_usados = {m["movLoteId"] for m in r.json()}
    assert lotes_usados == {valido}, "o FEFO consumiu o lote vencido"


def test_fefo_recusa_quando_so_ha_lote_vencido(client, admin, criar):
    """Só com lote vencido em estoque, a saída é recusada — nunca dispensa vencido."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Amoxicilina 500mg")
    vencido = criar.lote(produto, "L-V", str(date.today() - timedelta(days=1)))
    criar.entrada(vencido, 50)

    r = client.post("/api/v1/estoque/saida-fefo", headers=admin,
                    json={"produto_id": produto, "local_origem_id": 1, "quantidade": 1})
    assert r.status_code == 409
```

- [ ] **Step 2: Rodar e confirmar as falhas**

Run: `python -m pytest tests/test_estoque.py -k vencido -v`
Expected: 2 FAILED. O primeiro consome o lote vencido; o segundo devolve 201 em vez de 409.

- [ ] **Step 3: Filtrar vencidos em `_lotes_fefo`**

Acrescentar o filtro de validade. A função inteira fica:

```python
def _lotes_fefo(db: Session, local_id: int, produto_id: int):
    """Lotes de um produto com saldo no local, ordenados por validade mais próxima.

    Lotes vencidos são excluídos: sem isso o FEFO os priorizaria justamente por
    vencerem antes, dispensando medicamento vencido ao paciente.

    As linhas de saldo são travadas (FOR UPDATE) para que duas separações
    simultâneas não leiam o mesmo saldo e uma sobrescreva a baixa da outra.
    O `of=` restringe o lock a EstoqueSaldo — sem ele o JOIN travaria Lote junto.
    """
    return (
        db.query(EstoqueSaldo, Lote)
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .filter(
            EstoqueSaldo.estLocalId == local_id,
            Lote.lotProdutoId == produto_id,
            EstoqueSaldo.estQuantidade > 0,
            Lote.lotValidade >= date.today(),
        )
        .order_by(Lote.lotValidade.asc(), Lote.lotId.asc())
        .with_for_update(of=EstoqueSaldo)
        .all()
    )
```

`date` já está importado no topo do arquivo (`from datetime import date, timedelta`).

- [ ] **Step 4: Rodar e confirmar que passam**

Run: `python -m pytest tests/test_estoque.py -k vencido -v`
Expected: 2 PASSED

- [ ] **Step 5: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 68 passed. Se algum teste de requisição quebrar, verifique se ele semeia lote com validade no passado — corrija o teste, não a regra.

- [ ] **Step 6: Commit**

```bash
git add backend/services/estoque_service.py backend/tests/test_estoque.py
git commit -m "fix(estoque): FEFO nao dispensa mais lote vencido"
```

---

### Task 4: Cobertura de validade por período

**Files:**
- Modify: `backend/services/estoque_service.py` (`saida_fefo` e os chamadores internos)
- Modify: `backend/routers/estoque.py:150,171` (chamadores)
- Modify: `backend/services/requisicao_service.py` (`criar_requisicao`, `separar`)
- Modify: `backend/services/kit_service.py`
- Test: `backend/tests/test_estoque.py`, `backend/tests/test_kits.py`

**Interfaces:**
- Consumes: `_lotes_fefo(db, local_id, produto_id)` da Task 3
- Produces: `ResultadoFefo(movimentacoes: list[Movimentacao], atendida: Decimal, validade_curta: bool)`; `saida_fefo(..., validade_minima: date | None = None) -> ResultadoFefo`; `criar_requisicao(..., cobertura_dias: int | None = None)`

- [ ] **Step 1: Escrever os testes que falham**

```python
def test_fefo_prefere_lote_que_cobre_o_periodo(client, admin, criar):
    """Com cobertura exigida, escolhe o lote que dura o suficiente, não o que vence antes."""
    from datetime import date, timedelta
    from decimal import Decimal

    from core.database import SessionLocal
    from models.enums import TipoMovimentacao
    from services import estoque_service

    produto = criar.produto(nome="Losartana 50mg")
    curto = criar.lote(produto, "L-CURTO", str(date.today() + timedelta(days=10)))
    longo = criar.lote(produto, "L-LONGO", str(date.today() + timedelta(days=60)))
    criar.entrada(curto, 100)
    criar.entrada(longo, 100)

    s = SessionLocal()
    resultado = estoque_service.saida_fefo(
        s, produto_id=produto, local_origem_id=1, quantidade=10, usuario_id=1,
        tipo=TipoMovimentacao.SAIDA,
        validade_minima=date.today() + timedelta(days=30),
    )
    s.commit()
    assert {m.movLoteId for m in resultado.movimentacoes} == {longo}
    assert resultado.validade_curta is False
    s.close()


def test_fefo_usa_lote_curto_e_sinaliza(client, admin, criar):
    """Sem lote que cubra, despacha o disponível e marca validade curta."""
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.enums import TipoMovimentacao
    from services import estoque_service

    produto = criar.produto(nome="Enalapril 10mg")
    curto = criar.lote(produto, "L-CURTO", str(date.today() + timedelta(days=10)))
    criar.entrada(curto, 100)

    s = SessionLocal()
    resultado = estoque_service.saida_fefo(
        s, produto_id=produto, local_origem_id=1, quantidade=10, usuario_id=1,
        tipo=TipoMovimentacao.SAIDA,
        validade_minima=date.today() + timedelta(days=30),
    )
    s.commit()
    assert {m.movLoteId for m in resultado.movimentacoes} == {curto}
    assert resultado.validade_curta is True
    s.close()
```

- [ ] **Step 2: Rodar e confirmar as falhas**

Run: `python -m pytest tests/test_estoque.py -k cobre_o_periodo -v`
Expected: FAIL — `saida_fefo` não aceita `validade_minima` (`TypeError: unexpected keyword argument`).

- [ ] **Step 3: Criar o tipo de retorno e reescrever `saida_fefo`**

No topo de `backend/services/estoque_service.py`:

```python
from typing import NamedTuple


class ResultadoFefo(NamedTuple):
    """Saída de uma operação FEFO."""

    movimentacoes: list["Movimentacao"]
    atendida: Decimal
    validade_curta: bool  # True se foi preciso usar lote que não cobre o período
```

Substituir o corpo de `saida_fefo` da montagem dos candidatos até o `return`:

```python
    candidatos = _lotes_fefo(db, local_origem_id, produto_id)

    # Dois passes: primeiro os lotes que cobrem o período exigido (ainda em ordem
    # FEFO dentro desse grupo), depois os de validade curta. Um filtro rígido em vez
    # de dois passes deixaria o estoque curto apodrecer na prateleira — o oposto do
    # que o FEFO existe para evitar.
    curtos: list = []
    if validade_minima is not None:
        cobrem = [c for c in candidatos if c[1].lotValidade >= validade_minima]
        curtos = [c for c in candidatos if c[1].lotValidade < validade_minima]
        candidatos = cobrem + curtos

    disponivel = sum((_dec(s.estQuantidade) for s, _ in candidatos), Decimal("0"))
    if not parcial and disponivel < q_total:
        raise EstoqueError(
            f"Saldo insuficiente do produto no local (disponível {disponivel}, solicitado {q_total})."
        )

    alvo = min(q_total, disponivel) if parcial else q_total
    movimentacoes: list[Movimentacao] = []
    lotes_curtos = {lote.lotId for _, lote in curtos}
    usou_curto = False
    restante = alvo
    for saldo, lote in candidatos:
        if restante <= 0:
            break
        consumir = min(_dec(saldo.estQuantidade), restante)
        if tipo == TipoMovimentacao.TRANSFERENCIA:
            if local_destino_id is None:
                raise EstoqueError("Transferência exige local de destino.")
            mov = registrar_transferencia(
                db, lote_id=lote.lotId, local_origem_id=local_origem_id,
                local_destino_id=local_destino_id, quantidade=consumir, usuario_id=usuario_id,
                obs=obs, requisicao_id=requisicao_id,
            )
        else:
            mov = registrar_saida(
                db, lote_id=lote.lotId, local_origem_id=local_origem_id,
                quantidade=consumir, usuario_id=usuario_id, tipo=tipo, obs=obs,
                requisicao_id=requisicao_id,
            )
        if lote.lotId in lotes_curtos:
            usou_curto = True
        movimentacoes.append(mov)
        restante -= consumir
    return ResultadoFefo(movimentacoes, alvo - restante, usou_curto)
```

Acrescentar o parâmetro na assinatura, depois de `parcial: bool = False`:

```python
    validade_minima: date | None = None,
```

- [ ] **Step 4: Atualizar os chamadores internos de `saida_fefo`**

Em `backend/services/estoque_service.py`, `baixa_administracao` e `baixa_perda` fazem `movs, _ = saida_fefo(...)`. Trocar por:

```python
    resultado = saida_fefo(
        db,
        produto_id=produto_id,
        local_origem_id=casa.locId,
        quantidade=quantidade,
        usuario_id=usuario_id,
        tipo=TipoMovimentacao.BAIXA,   # em baixa_perda: TipoMovimentacao.PERDA
        obs=obs or "Baixa por administração",   # em baixa_perda: "Perda de dosagem"
    )
    return resultado.movimentacoes
```

Em `backend/routers/estoque.py`, nas linhas ~150 e ~171, trocar `movs, _ = estoque_service.saida_fefo(...)` por `movs = estoque_service.saida_fefo(...).movimentacoes`.

Em `backend/services/requisicao_service.py`, dentro de `separar`:

```python
        resultado = estoque_service.saida_fefo(
            db,
            produto_id=item.rqiProdutoId,
            local_origem_id=central.locId,
            quantidade=item.rqiQtdeSolicitada,
            usuario_id=usuario_id,
            tipo=TipoMovimentacao.SAIDA,
            requisicao_id=req.reqId,
            parcial=True,
            obs=f"Separação requisição #{req.reqId}",
            validade_minima=validade_minima,
        )
        item.rqiQtdeEnviada = resultado.atendida
```

- [ ] **Step 5: Rodar e confirmar que os dois testes passam**

Run: `python -m pytest tests/test_estoque.py -k "cobre_o_periodo or lote_curto" -v`
Expected: 2 PASSED

- [ ] **Step 6: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 70 passed.

- [ ] **Step 7: Commit**

```bash
git add backend/services/estoque_service.py backend/routers/estoque.py backend/services/requisicao_service.py backend/tests/test_estoque.py
git commit -m "feat(estoque): FEFO em dois passes com cobertura minima de validade"
```

---

### Task 5: Origem da cobertura e alerta de validade curta

**Files:**
- Modify: `backend/services/requisicao_service.py` (`criar_requisicao`, `separar`)
- Modify: `backend/services/kit_service.py`
- Test: `backend/tests/test_kits.py`

**Interfaces:**
- Consumes: `ResultadoFefo.validade_curta` e `saida_fefo(..., validade_minima=)` da Task 4
- Produces: `Requisicao.reqCoberturaDias` preenchido na origem; alerta `ENVIO_VALIDADE_CURTA`

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/test_kits.py`:

```python
def test_requisicao_do_kit_grava_cobertura(client, admin, criar):
    """A requisição gerada por um kit guarda o intervalo do kit como cobertura."""
    from core.database import SessionLocal
    from models.requisicao import Requisicao

    paciente, _casa = criar.paciente_com_casa("Paciente Kit Cobertura")
    produto = criar.produto(nome="Metformina 850mg")
    # KitCreate usa snake_case (paciente_id/nome/intervalo_dias); a resposta é KitOut em camelCase.
    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": paciente, "nome": "Kit mensal", "intervalo_dias": 30,
        "itens": [{"produto_id": produto, "quantidade": 30}],
    }).json()["kitId"]

    r = client.post(f"/api/v1/kits/{kit}/gerar", headers=admin)
    assert r.status_code in (200, 201)

    s = SessionLocal()
    req = s.query(Requisicao).filter(Requisicao.reqPacienteId == paciente).one()
    assert req.reqCoberturaDias == 30
    s.close()
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `python -m pytest tests/test_kits.py::test_requisicao_do_kit_grava_cobertura -v`
Expected: FAIL — `reqCoberturaDias` vem `None`.

- [ ] **Step 3: Aceitar a cobertura em `criar_requisicao`**

Em `backend/services/requisicao_service.py`, acrescentar o parâmetro na assinatura:

```python
def criar_requisicao(
    db: Session, *, paciente_id: int, itens: list[dict], usuario_id: int,
    urgencia: NivelUrgencia = NivelUrgencia.PADRAO, cobertura_dias: int | None = None,
) -> Requisicao:
```

E gravá-lo na construção da `Requisicao`:

```python
        reqUsuarioSolicitanteId=usuario_id,
        reqCoberturaDias=cobertura_dias,
```

- [ ] **Step 4: Passar o intervalo do kit**

Em `backend/services/kit_service.py`, na chamada dentro de `gerar_requisicao_do_kit`:

```python
    req = requisicao_service.criar_requisicao(
        db,
        paciente_id=kit.kitPacienteId,
        itens=itens,
        usuario_id=usuario_id,
        urgencia=NivelUrgencia.PADRAO,
        cobertura_dias=kit.kitIntervaloDias,
    )
```

- [ ] **Step 5: Passar a janela da prescrição**

Em `backend/routers/pacientes.py`, na rota `solicitar_da_receita` (~linha 474). A receita já é
carregada na primeira linha da função; aproveite o retorno em vez de consultá-la de novo:

```python
    receita = _receita_do_paciente(db, paciente_id, rec_id)
```

E calcule a cobertura antes de criar a requisição. Receita permanente não tem horizonte definido,
então fica sem exigência:

```python
    # Prescrição com período: o envio precisa durar até o fim dela.
    # Permanente não tem horizonte definido, então não há cobertura a exigir.
    cobertura = None
    if not receita.recPermanente and receita.recPeriodoFim:
        dias = (receita.recPeriodoFim - date.today()).days
        cobertura = dias if dias > 0 else None
```

E passar `cobertura_dias=cobertura` na chamada a `criar_requisicao`. Garanta que `date` está
importado no topo do arquivo.

- [ ] **Step 6: Consumir a cobertura e alertar na separação**

Em `backend/services/requisicao_service.py`, dentro de `separar`, antes do laço dos itens:

```python
    # Cobertura exigida: a requisição precisa durar até o próximo envio.
    # NULL (pedido avulso ou prescrição permanente) = sem exigência.
    validade_minima = (
        date.today() + timedelta(days=req.reqCoberturaDias)
        if req.reqCoberturaDias
        else None
    )
    houve_validade_curta = False
```

Dentro do laço, após `item.rqiQtdeEnviada = resultado.atendida`:

```python
        if resultado.validade_curta:
            houve_validade_curta = True
```

Depois do laço, antes de mudar o status:

```python
    if houve_validade_curta:
        db.add(
            Alerta(
                aleTipo="ENVIO_VALIDADE_CURTA",
                aleRequisicaoId=req.reqId,
                aleMensagem=(
                    f"Requisição #{req.reqId} despachada com lote que não cobre "
                    f"os {req.reqCoberturaDias} dias do período."
                ),
                aleDestinoPerfil="FARMACEUTICO",
            )
        )
```

Garantir que `date` e `timedelta` estão importados no topo do arquivo:

```python
from datetime import date, timedelta
```

- [ ] **Step 7: Rodar e confirmar que passa**

Run: `python -m pytest tests/test_kits.py::test_requisicao_do_kit_grava_cobertura -v`
Expected: PASS

- [ ] **Step 8: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 71 passed.

- [ ] **Step 9: Commit**

```bash
git add backend/services/requisicao_service.py backend/services/kit_service.py backend/routers/pacientes.py backend/tests/test_kits.py
git commit -m "feat(requisicoes): cobertura de validade vinda do kit e da prescricao"
```

---

### Task 6: Serviço e endpoints de quarentena

**Files:**
- Modify: `backend/services/estoque_service.py` (`registrar_transferencia`, funções novas)
- Modify: `backend/routers/estoque.py`
- Modify: `backend/schemas/estoque.py`
- Test: `backend/tests/test_estoque.py`

**Interfaces:**
- Consumes: `local_quarentena(db)` (Task 1), `TipoMovimentacao.BLOQUEIO` (Task 1)
- Produces: `lotes_vencidos_no_local(db, local_id) -> list[tuple[EstoqueSaldo, Lote, Produto]]`; `enviar_para_quarentena(db, *, local_origem_id, lote_id, quantidade, usuario_id, obs=None) -> Movimentacao`; endpoints `GET /api/v1/estoque/vencidos`, `POST /api/v1/estoque/quarentena`, `GET /api/v1/estoque/quarentena`

- [ ] **Step 1: Escrever os testes que falham**

```python
def test_bloqueio_move_vencido_para_quarentena(client, admin, criar):
    """Confirmar o bloqueio tira o saldo da origem e registra movimentação BLOQUEIO."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Captopril 25mg")
    vencido = criar.lote(produto, "L-V", str(date.today() - timedelta(days=5)))
    criar.entrada(vencido, 40)

    vencidos = client.get("/api/v1/estoque/vencidos", headers=admin,
                          params={"local_id": 1}).json()
    assert len(vencidos) == 1
    assert vencidos[0]["loteId"] == vencido

    r = client.post("/api/v1/estoque/quarentena", headers=admin, json={
        "local_origem_id": 1,
        "itens": [{"lote_id": vencido, "quantidade": 40}],
        "obs": "Retirado da prateleira",
    })
    assert r.status_code == 201
    assert r.json()[0]["movTipo"] == "BLOQUEIO"

    assert client.get("/api/v1/estoque/vencidos", headers=admin,
                      params={"local_id": 1}).json() == []


def test_bloqueio_recusa_lote_ainda_valido(client, admin, criar):
    """Só lote vencido pode ir para quarentena."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Sinvastatina 20mg")
    valido = criar.lote(produto, "L-OK", str(date.today() + timedelta(days=90)))
    criar.entrada(valido, 10)

    r = client.post("/api/v1/estoque/quarentena", headers=admin, json={
        "local_origem_id": 1, "itens": [{"lote_id": valido, "quantidade": 10}],
    })
    assert r.status_code == 409
```

- [ ] **Step 2: Rodar e confirmar as falhas**

Run: `python -m pytest tests/test_estoque.py -k quarentena -v`
Expected: FAIL com 404 — as rotas não existem.

- [ ] **Step 3: Permitir tipo na transferência**

Em `backend/services/estoque_service.py`, `registrar_transferencia` ganha o parâmetro `tipo` e o usa no `movTipo`:

```python
def registrar_transferencia(
    db: Session, *, lote_id: int, local_origem_id: int, local_destino_id: int,
    quantidade, usuario_id: int, obs=None, requisicao_id: int | None = None,
    tipo: TipoMovimentacao = TipoMovimentacao.TRANSFERENCIA,
) -> Movimentacao:
```

e dentro, `movTipo=tipo.value`.

- [ ] **Step 4: Escrever as funções de quarentena**

Ao final de `backend/services/estoque_service.py`:

```python
def lotes_vencidos_no_local(db: Session, local_id: int):
    """Lotes vencidos que ainda têm saldo no local (candidatos a quarentena)."""
    return (
        db.query(EstoqueSaldo, Lote, Produto)
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .join(Produto, Produto.proId == Lote.lotProdutoId)
        .filter(
            EstoqueSaldo.estLocalId == local_id,
            EstoqueSaldo.estQuantidade > 0,
            Lote.lotValidade < date.today(),
        )
        .order_by(Lote.lotValidade.asc())
        .all()
    )


def enviar_para_quarentena(
    db: Session, *, local_origem_id: int, lote_id: int, quantidade, usuario_id: int, obs=None
) -> Movimentacao:
    """Move um lote vencido do local de origem para a quarentena global."""
    lote = db.get(Lote, lote_id)
    if lote is None:
        raise EstoqueError("Lote não encontrado.")
    if lote.lotValidade >= date.today():
        raise EstoqueError("Só é possível bloquear lote vencido.")
    quarentena = local_quarentena(db)
    return registrar_transferencia(
        db,
        lote_id=lote_id,
        local_origem_id=local_origem_id,
        local_destino_id=quarentena.locId,
        quantidade=quantidade,
        usuario_id=usuario_id,
        obs=obs or "Bloqueio de lote vencido",
        tipo=TipoMovimentacao.BLOQUEIO,
    )
```

A validação de quantidade contra o saldo já acontece dentro de `_ajustar_saldo`, que levanta `EstoqueError` se o delta negativo exceder o saldo.

- [ ] **Step 5: Acrescentar os schemas**

Em `backend/schemas/estoque.py`:

```python
class LoteVencidoOut(BaseModel):
    """Lote vencido com saldo em um local."""

    loteId: int
    loteNumero: str
    validade: date
    produtoId: int
    produtoNome: str
    quantidade: float
    diasVencido: int


class ItemQuarentenaIn(BaseModel):
    lote_id: int
    quantidade: float


class QuarentenaIn(BaseModel):
    local_origem_id: int
    itens: list[ItemQuarentenaIn]
    obs: str | None = None
```

- [ ] **Step 6: Acrescentar os endpoints**

Em `backend/routers/estoque.py`:

```python
@router.get("/vencidos", response_model=list[LoteVencidoOut],
            dependencies=[Depends(get_current_user)])
def vencidos(local_id: int, db: Session = Depends(get_db)):
    """Lotes vencidos que ainda têm saldo no local informado."""
    hoje = date.today()
    return [
        LoteVencidoOut(
            loteId=lote.lotId, loteNumero=lote.lotNumero, validade=lote.lotValidade,
            produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade), diasVencido=(hoje - lote.lotValidade).days,
        )
        for s, lote, prod in estoque_service.lotes_vencidos_no_local(db, local_id)
    ]


@router.post("/quarentena", response_model=list[MovimentacaoOut],
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(get_current_user)])
def bloquear(dados: QuarentenaIn, db: Session = Depends(get_db),
             usuario: Usuario = Depends(get_current_user)):
    """Confirma a retirada física de lotes vencidos e os move para a quarentena."""
    movs = []
    try:
        for item in dados.itens:
            movs.append(estoque_service.enviar_para_quarentena(
                db, local_origem_id=dados.local_origem_id, lote_id=item.lote_id,
                quantidade=item.quantidade, usuario_id=usuario.usuId, obs=dados.obs,
            ))
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    for m in movs:
        db.refresh(m)
    return movs


@router.get("/quarentena", response_model=list[SaldoItemOut],
            dependencies=[Depends(_pode_operar)])
def saldo_quarentena(db: Session = Depends(get_db)):
    """Saldo em quarentena — relatório do que foi bloqueado por vencimento."""
    quarentena = estoque_service.local_quarentena(db)
    return _montar_saldo(estoque_service.saldo_por_local(db, quarentena.locId))
```

A rota `GET /saldo/{local_id}` (linhas ~43-55) já monta essa mesma lista inline. Extraia a
montagem para um helper de módulo, logo abaixo de `_commit_ou_erro`, e faça as duas rotas o
chamarem — assim a construção do `SaldoItemOut` não fica duplicada:

```python
def _montar_saldo(linhas) -> list[SaldoItemOut]:
    """Converte as tuplas (saldo, lote, produto) do serviço em SaldoItemOut."""
    return [
        SaldoItemOut(
            localId=s.estLocalId, loteId=lote.lotId, loteNumero=lote.lotNumero,
            validade=lote.lotValidade, produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade),
        )
        for s, lote, prod in linhas
    ]
```

O corpo de `saldo` passa a ser `return _montar_saldo(estoque_service.saldo_por_local(db, local_id))`.

Acrescentar `LoteVencidoOut` e `QuarentenaIn` ao bloco de import de `schemas.estoque`.

- [ ] **Step 7: Acrescentar as rotas do enfermeiro, escopadas ao paciente**

As rotas acima servem à farmácia e exigem o `local_id`, que o app do enfermeiro não conhece — ele
trabalha por paciente (`/pacientes/{id}/estoque`, `/pacientes/{id}/perdas`). Acrescente o par
equivalente em `backend/routers/pacientes.py`, junto das outras rotas de paciente, para herdar o
RBAC por paciente que já existe ali:

Atenção ao padrão de RBAC deste arquivo: **não existe** dependência `_pode_ver_paciente`. O
`_pode_editar` que está no topo do módulo é `require_perfil(ADMINISTRADOR, FARMACEUTICO)` e
**exclui o enfermeiro** — usá-lo aqui quebraria justamente quem precisa da tela. As rotas do
enfermeiro (`/{id}/estoque`, `/{id}/perdas`) usam `Depends(get_current_user)` no decorador e
chamam `_exigir_acesso(db, usuario, paciente_id)` na primeira linha do corpo, que valida o
vínculo. Siga exatamente esse padrão:

```python
@router.get("/{paciente_id}/vencidos", dependencies=[Depends(get_current_user)])
def vencidos_da_casa(paciente_id: int, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    """Lotes vencidos que ainda constam no estoque da Casa do paciente."""
    _exigir_acesso(db, usuario, paciente_id)
    casa = estoque_service.local_satelite_do_paciente(db, paciente_id)
    hoje = date.today()
    return {
        "casaId": casa.locId,
        "itens": [
            {
                "loteId": lote.lotId, "loteNumero": lote.lotNumero,
                "validade": str(lote.lotValidade), "produtoId": prod.proId,
                "produtoNome": prod.proNome, "quantidade": float(s.estQuantidade),
                "diasVencido": (hoje - lote.lotValidade).days,
            }
            for s, lote, prod in estoque_service.lotes_vencidos_no_local(db, casa.locId)
        ],
    }


@router.post("/{paciente_id}/vencidos/retirar", dependencies=[Depends(get_current_user)])
def retirar_vencidos(paciente_id: int, dados: QuarentenaCasaIn, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    """Enfermeiro confirma a retirada física: move os vencidos da Casa para a quarentena."""
    _exigir_acesso(db, usuario, paciente_id)
    casa = estoque_service.local_satelite_do_paciente(db, paciente_id)
    try:
        for item in dados.itens:
            estoque_service.enviar_para_quarentena(
                db, local_origem_id=casa.locId, lote_id=item.lote_id,
                quantidade=item.quantidade, usuario_id=usuario.usuId,
                obs="Retirado pelo enfermeiro na casa do paciente",
            )
        db.commit()
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    return {"retirados": len(dados.itens)}
```

Em `backend/schemas/paciente.py`:

```python
class ItemQuarentenaCasaIn(BaseModel):
    lote_id: int
    quantidade: float


class QuarentenaCasaIn(BaseModel):
    itens: list[ItemQuarentenaCasaIn]
```

`QuarentenaCasaIn` precisa ser importado no bloco de imports de `schemas.paciente` no topo do router.

- [ ] **Step 8: Rodar e confirmar que passam**

Run: `python -m pytest tests/test_estoque.py -k quarentena -v`
Expected: 2 PASSED

- [ ] **Step 9: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 73 passed.

- [ ] **Step 10: Commit**

```bash
git add backend/services/estoque_service.py backend/routers/estoque.py backend/routers/pacientes.py backend/schemas/estoque.py backend/schemas/paciente.py backend/tests/test_estoque.py
git commit -m "feat(estoque): servico e endpoints de quarentena de lote vencido"
```

---

### Task 7: Varredura diária de vencidos

**Files:**
- Create: `backend/services/vencidos_service.py`
- Modify: `backend/main.py` (agendador + correção da guarda de teste)
- Test: `backend/tests/test_estoque.py`

**Interfaces:**
- Consumes: `enviar_para_quarentena`, `lotes_vencidos_no_local` (Task 6)
- Produces: `vencidos_service.varrer_vencidos(db, usuario_id: int) -> dict` com as chaves `bloqueados` e `alertas`

- [ ] **Step 1: Escrever o teste que falha**

```python
def test_varredura_bloqueia_central_mas_nao_a_casa(client, admin, criar):
    """A varredura move o vencido da farmácia e apenas alerta o da casa do paciente."""
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.alerta import Alerta
    from models.estoque import EstoqueSaldo
    from services import vencidos_service

    paciente, casa = criar.paciente_com_casa("Paciente Vencido")
    produto = criar.produto(nome="Omeprazol 20mg")
    lote = criar.lote(produto, "L-V", str(date.today() - timedelta(days=3)))
    criar.entrada(lote, 100, local_id=1)      # farmácia central
    criar.entrada(lote, 20, local_id=casa)    # casa do paciente

    s = SessionLocal()
    resumo = vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()

    assert resumo["bloqueados"] == 1

    central = s.query(EstoqueSaldo).filter(
        EstoqueSaldo.estLocalId == 1, EstoqueSaldo.estLoteId == lote).first()
    assert float(central.estQuantidade) == 0.0, "a central deveria ter sido esvaziada"

    na_casa = s.query(EstoqueSaldo).filter(
        EstoqueSaldo.estLocalId == casa, EstoqueSaldo.estLoteId == lote).first()
    assert float(na_casa.estQuantidade) == 20.0, "a casa não pode ser movida sem o enfermeiro"

    tipos = {a.aleTipo for a in s.query(Alerta).all()}
    assert "VENCIDO_NA_CASA" in tipos
    assert "LOTE_VENCIDO_BLOQUEADO" in tipos

    # Segunda passada no mesmo dia não duplica o alerta da casa.
    vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()
    na_casa_alertas = s.query(Alerta).filter(Alerta.aleTipo == "VENCIDO_NA_CASA").count()
    assert na_casa_alertas == 1
    s.close()
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `python -m pytest tests/test_estoque.py::test_varredura_bloqueia_central_mas_nao_a_casa -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'services.vencidos_service'`

- [ ] **Step 3: Criar `backend/services/vencidos_service.py`**

```python
"""Varredura diária de lotes vencidos.

Na farmácia central o bloqueio é automático — a farmácia controla o material
fisicamente. Nas casas dos pacientes a varredura apenas alerta: o saldo só sai
quando o enfermeiro confirmar que separou o medicamento, senão o sistema passaria
a divergir do que está de fato na casa.
"""

from sqlalchemy.orm import Session

from models.alerta import Alerta
from models.local import Local
from services import estoque_service


def _ja_alertado(db: Session, tipo: str, mensagem: str) -> bool:
    """Há alerta não lido idêntico? Evita repetir o aviso a cada varredura."""
    return (
        db.query(Alerta)
        .filter(Alerta.aleTipo == tipo, Alerta.aleMensagem == mensagem, Alerta.aleLido == False)  # noqa: E712
        .first()
        is not None
    )


def varrer_vencidos(db: Session, usuario_id: int) -> dict:
    """Bloqueia os vencidos da central e alerta os das casas. Não commita."""
    bloqueados = 0
    alertas = 0

    for central in db.query(Local).filter(Local.locTipo == "CENTRAL", Local.locAtivo == True):  # noqa: E712
        for saldo, lote, produto in estoque_service.lotes_vencidos_no_local(db, central.locId):
            estoque_service.enviar_para_quarentena(
                db, local_origem_id=central.locId, lote_id=lote.lotId,
                quantidade=saldo.estQuantidade, usuario_id=usuario_id,
                obs="Bloqueio automático por vencimento",
            )
            bloqueados += 1
            db.add(Alerta(
                aleTipo="LOTE_VENCIDO_BLOQUEADO",
                aleMensagem=(
                    f"Lote {lote.lotNumero} de {produto.proNome} venceu em "
                    f"{lote.lotValidade} e foi movido para a quarentena."
                ),
                aleDestinoPerfil="FARMACEUTICO",
            ))
            alertas += 1

    for casa in db.query(Local).filter(Local.locTipo == "SATELITE", Local.locAtivo == True):  # noqa: E712
        vencidos = estoque_service.lotes_vencidos_no_local(db, casa.locId)
        if not vencidos:
            continue
        mensagem = (
            f"{len(vencidos)} item(ns) vencido(s) na {casa.locNome}. "
            "O enfermeiro precisa separar e confirmar a retirada."
        )
        if _ja_alertado(db, "VENCIDO_NA_CASA", mensagem):
            continue
        db.add(Alerta(
            aleTipo="VENCIDO_NA_CASA",
            aleMensagem=mensagem,
            aleDestinoPerfil="FARMACEUTICO",
        ))
        alertas += 1

    db.flush()
    return {"bloqueados": bloqueados, "alertas": alertas}
```

- [ ] **Step 4: Corrigir a guarda do agendador e pendurar a varredura**

Em `backend/main.py`, a guarda atual (`settings.db_name.endswith("_Test")`) não pega o banco de teste real, que se chama `homecare_test` em minúsculas — resquício da era SQL Server. Corrigir:

```python
    if settings.kit_scheduler_enabled and not settings.db_name.lower().endswith("_test"):
```

Na função `_processar_kits_uma_vez`, após o processamento dos kits e antes do `commit`, acrescentar a varredura, para reaproveitar o mesmo ciclo diário e a mesma sessão:

```python
        resumo = vencidos_service.varrer_vencidos(db, usuario_id=usuario_id)
        if resumo["bloqueados"]:
            logger.info("Varredura: %d lote(s) vencido(s) bloqueado(s).", resumo["bloqueados"])
```

Acrescentar o import no topo: `from services import vencidos_service`.

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `python -m pytest tests/test_estoque.py::test_varredura_bloqueia_central_mas_nao_a_casa -v`
Expected: PASS

- [ ] **Step 6: Rodar a suíte inteira**

Run: `python -m pytest`
Expected: 74 passed. Se o agendador começar a interferir nos testes por causa da guarda corrigida, confirme que o conftest define `DB_NAME=homecare_test` antes de importar `main` — a guarda agora o reconhece e não sobe a tarefa.

- [ ] **Step 7: Commit**

```bash
git add backend/services/vencidos_service.py backend/main.py backend/tests/test_estoque.py
git commit -m "feat(estoque): varredura diaria de vencidos + corrige guarda do agendador em teste"
```

---

### Task 8: Tela do enfermeiro para retirar vencidos

**Files:**
- Create: `frontend/src/pages/enfermeiro/RetirarVencidos.jsx`
- Modify: `frontend/src/App.jsx` (import + rota dentro do grupo `EnfermeiroLayout`)
- Modify: `frontend/src/components/EnfermeiroLayout.jsx` (arrays `MENU` e `TITULOS`)
- Modify: `frontend/src/pageInfo.js` (namespace `ENFERMEIRO`)

**Interfaces:**
- Consumes: `GET /api/v1/pacientes/{id}/vencidos` → `{casaId, itens:[{loteId, loteNumero, validade, produtoId, produtoNome, quantidade, diasVencido}]}` e `POST /api/v1/pacientes/{id}/vencidos/retirar` com `{itens:[{lote_id, quantidade}]}` (Task 6)
- Produces: rota `/vencidos`

**Fatos do código já verificados — use-os, não adivinhe:**

| Item | Valor real |
|---|---|
| Rotas do enfermeiro | são de **raiz** (`/perdas`, `/estoque`), não sob `/enfermeiro/` |
| `PageHeader` | `({ title, subtitle, children })` — em inglês |
| `EmptyState` | `({ Icone, titulo, descricao, children })` — `Icone` maiúsculo |
| Skeleton de lista | `SkeletonList({ rows })`; `Skeleton` só aceita `className` |
| `pageInfo.js` | `{ titulo, resumo, topicos: [] }`, dentro do objeto `ENFERMEIRO` |
| Contexto do paciente | `usePaciente()` de `../../patient/PatientContext.jsx` → `paciente.pacId` |
| Toast | `useToast()` de `../../components/Toast.jsx` → `toast.success` / `toast.error` |

- [ ] **Step 1: Ler a tela modelo**

Abra `frontend/src/pages/enfermeiro/RegistrarPerda.jsx`. Ela já resolve tudo que esta tela precisa: contexto do paciente, chamada à API, carregamento, erro e toast. Siga a mesma estrutura e os mesmos componentes.

- [ ] **Step 2: Criar `frontend/src/pages/enfermeiro/RetirarVencidos.jsx`**

```jsx
import { useEffect, useState } from "react";
import { PackageX } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";
import { Btn, EmptyState, PageHeader, SkeletonList } from "../../components/ui.jsx";

const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");

export default function RetirarVencidos() {
  const { paciente } = usePaciente();
  const [itens, setItens] = useState([]);
  const [marcados, setMarcados] = useState({});   // loteId -> quantidade a retirar
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  async function carregar() {
    setCarregando(true);
    try {
      const r = await api.get(`/pacientes/${paciente.pacId}/vencidos`);
      setItens(r.data.itens || []);
      setMarcados({});
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar os vencidos."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alternar(item) {
    setMarcados((atual) => {
      const copia = { ...atual };
      if (copia[item.loteId] !== undefined) delete copia[item.loteId];
      else copia[item.loteId] = item.quantidade;   // começa com o saldo inteiro
      return copia;
    });
  }

  function mudarQuantidade(item, valor) {
    // Nunca deixa passar do saldo da casa — o backend recusa, mas avisar antes é melhor.
    const q = Math.min(Number(valor) || 0, item.quantidade);
    setMarcados((atual) => ({ ...atual, [item.loteId]: q }));
  }

  async function confirmar() {
    const selecionados = Object.entries(marcados)
      .map(([loteId, quantidade]) => ({ lote_id: Number(loteId), quantidade }))
      .filter((i) => i.quantidade > 0);
    if (!selecionados.length) return toast.error("Marque ao menos um item.");
    setSalvando(true);
    try {
      await api.post(`/pacientes/${paciente.pacId}/vencidos/retirar`, { itens: selecionados });
      toast.success("Retirada confirmada. Os itens saíram do estoque da casa.");
      await carregar();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Não foi possível confirmar a retirada.");
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) return <SkeletonList rows={4} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Retirar vencidos"
        subtitle="Separe fisicamente os itens antes de confirmar."
      />

      {itens.length === 0 ? (
        <EmptyState
          Icone={PackageX}
          titulo="Nenhum medicamento vencido"
          descricao="Não há itens vencidos no estoque desta casa."
        />
      ) : (
        <>
          <p className="text-sm text-dim">
            Ao confirmar, os itens marcados saem do estoque da casa e vão para a quarentena
            da farmácia, com registro de quem retirou e quando.
          </p>

          <ul className="space-y-2">
            {itens.map((i) => {
              const marcado = marcados[i.loteId] !== undefined;
              return (
                <li key={i.loteId} className="rounded-lg border border-dim/30 bg-panel p-3">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" checked={marcado} onChange={() => alternar(i)}
                           className="mt-1" />
                    <span className="flex-1">
                      <span className="block font-semibold text-text">{i.produtoNome}</span>
                      <span className="block text-sm text-dim">
                        Lote {i.loteNumero} · venceu em {fmt(i.validade)} · há {i.diasVencido} dia(s)
                      </span>
                      <span className="block text-sm text-dim">Na casa: {i.quantidade}</span>
                    </span>
                  </label>
                  {marcado && (
                    <div className="mt-2 flex items-center gap-2 pl-7">
                      <span className="text-sm text-dim">Retirar:</span>
                      <input
                        type="number" min="0" max={i.quantidade} step="any"
                        value={marcados[i.loteId]}
                        onChange={(e) => mudarQuantidade(i, e.target.value)}
                        className="w-28 rounded border border-dim/40 bg-bg px-2 py-1"
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <Btn onClick={confirmar} disabled={salvando || !Object.keys(marcados).length}>
            {salvando ? "Confirmando..." : "Confirmar retirada"}
          </Btn>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Registrar a rota em `frontend/src/App.jsx`**

Import junto dos outros do enfermeiro (perto da linha 19):

```jsx
import RetirarVencidos from "./pages/enfermeiro/RetirarVencidos.jsx";
```

Rota dentro do grupo `EnfermeiroLayout`, logo após a linha de `/perdas`:

```jsx
            <Route path="/vencidos" element={<RetirarVencidos />} />
```

- [ ] **Step 4: Acrescentar ao menu e ao título em `frontend/src/components/EnfermeiroLayout.jsx`**

No array `MENU`, logo após a entrada de "Registrar perda":

```jsx
  { to: "/vencidos", rotulo: "Retirar vencidos", Icone: PackageX },
```

No objeto `TITULOS`:

```jsx
  "/vencidos": "Retirar vencidos",
```

Acrescente `PackageX` ao import de `lucide-react` no topo do arquivo.

- [ ] **Step 5: Acrescentar a descrição em `frontend/src/pageInfo.js`**

Dentro do objeto `ENFERMEIRO` (não o `ADMIN`), seguindo o formato dos vizinhos:

```js
  "/vencidos": {
    titulo: "Retirar vencidos",
    resumo: "Lista os medicamentos vencidos que ainda constam no estoque desta casa.",
    topicos: [
      "Separe fisicamente os itens antes de marcar e confirmar.",
      "Ao confirmar, o saldo sai da casa e vai para a quarentena da farmácia.",
      "Fica registrado quem retirou, quando, de qual lote e a quantidade.",
    ],
  },
```

- [ ] **Step 6: Verificar que compila**

Run: `cd frontend && npm run build`
Expected: build conclui sem erro.

- [ ] **Step 7: Conferir na aplicação rodando**

Suba com `Iniciar/iniciar.bat`, entre como enfermeiro, escolha um paciente e abra "Retirar vencidos" pelo drawer. Sem lote vencido na casa, a tela deve mostrar o estado vazio — não uma lista em branco nem erro.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/pages/enfermeiro/RetirarVencidos.jsx frontend/src/App.jsx frontend/src/components/EnfermeiroLayout.jsx frontend/src/pageInfo.js
git commit -m "feat(enfermeiro): tela de retirada de medicamento vencido da casa"
```

---

### Task 9: Reconexão do WebSocket de alertas

**Files:**
- Modify: `backend/routers/ws.py`
- Modify: `frontend/src/alerts/AlertsContext.jsx`
- Test: `backend/tests/test_alertas_ws.py` (criar)

**Interfaces:**
- Consumes: nada das tasks anteriores — esta task é independente e pode ser feita a qualquer momento
- Produces: `AlertsContext` com `aoVivo: "ao-vivo" | "reconectando" | "offline"`

- [ ] **Step 1: Escrever o teste do pong que falha**

Criar `backend/tests/test_alertas_ws.py`:

```python
"""Testes do canal WebSocket de alertas."""


def test_ws_responde_pong_ao_ping(client, admin):
    """O heartbeat do cliente precisa de resposta para detectar conexão morta."""
    token = admin["Authorization"].split(" ", 1)[1]
    with client.websocket_connect(f"/api/v1/ws/alertas?token={token}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `python -m pytest tests/test_alertas_ws.py -v`
Expected: FAIL — o servidor lê e descarta a mensagem, então o `receive_text` fica sem resposta e estoura o timeout.

- [ ] **Step 3: Responder ao ping em `backend/routers/ws.py`**

No laço da conexão, trocar o corpo:

```python
    await gerenciador.conectar(ws)
    try:
        # Mantém a conexão viva. Responde ao heartbeat do cliente para que ele
        # detecte conexão morta (TCP half-open, em que onclose nunca dispara).
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_text("pong")
    except WebSocketDisconnect:
        gerenciador.desconectar(ws)
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python -m pytest tests/test_alertas_ws.py -v`
Expected: PASS

- [ ] **Step 5: Reescrever a conexão em `frontend/src/alerts/AlertsContext.jsx`**

Substituir o `useEffect` da conexão. As três camadas cobrem falhas diferentes: o backoff pega a queda que o `onclose` detecta, o ping/pong pega a conexão morta que ele não detecta, e a reconciliação pega o que nasceu durante a janela fora do ar.

```jsx
  useEffect(() => {
    if (!ativo) {
      setAlertas([]);
      setAoVivo("offline");
      return;
    }
    let montado = true;
    let ws = null;
    let tentativa = 0;
    let timerReconexao = null;
    let timerPing = null;
    let timerPong = null;
    let timerReconciliar = null;

    const buscar = () =>
      api.get("/alertas", { params: { apenas_nao_lidos: true } })
        .then((r) => { if (montado) setAlertas(r.data); })
        .catch(() => {});

    const limparTimers = () => {
      clearInterval(timerPing);
      clearTimeout(timerPong);
    };

    const agendarReconexao = () => {
      if (!montado) return;
      // 1s, 2s, 4s... até 30s, com jitter para não sincronizar vários clientes.
      const espera = Math.min(1000 * 2 ** tentativa, 30000) * (0.5 + Math.random() / 2);
      tentativa += 1;
      setAoVivo("reconectando");
      timerReconexao = setTimeout(conectar, espera);
    };

    const conectar = () => {
      if (!montado) return;
      const token = getToken();
      if (!token) return;
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/api/v1/ws/alertas?token=${token}`);

      ws.onopen = () => {
        if (!montado) return;
        tentativa = 0;
        setAoVivo("ao-vivo");
        buscar();            // reconcilia o que chegou enquanto estávamos fora
        timerPing = setInterval(() => {
          if (ws?.readyState !== WebSocket.OPEN) return;
          ws.send("ping");
          // Sem pong na janela, a conexão está morta mesmo parecendo aberta.
          timerPong = setTimeout(() => ws?.close(), 10000);
        }, 25000);
      };

      ws.onmessage = (ev) => {
        if (ev.data === "pong") { clearTimeout(timerPong); return; }
        try {
          const a = JSON.parse(ev.data);
          setAlertas((atual) => (atual.some((x) => x.aleId === a.aleId) ? atual : [a, ...atual]));
        } catch {
          /* ignora payload inválido */
        }
      };

      ws.onclose = () => {
        limparTimers();
        if (montado) agendarReconexao();
      };
    };

    buscar();
    conectar();
    // Rede de segurança: mesmo com o socket aparentemente saudável, reconcilia.
    timerReconciliar = setInterval(buscar, 60000);

    return () => {
      montado = false;
      limparTimers();
      clearTimeout(timerReconexao);
      clearInterval(timerReconciliar);
      if (ws) { ws.onclose = null; ws.close(); }   // não reagenda ao desmontar
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, usuario?.usuId]);
```

Trocar o estado inicial de `aoVivo` para string:

```jsx
  const [aoVivo, setAoVivo] = useState("offline");
```

E o default do contexto:

```jsx
const AlertsContext = createContext({ alertas: [], aoVivo: "offline", marcarLido: () => {} });
```

- [ ] **Step 6: Atualizar quem lê `aoVivo`**

`aoVivo` deixou de ser booleano. Rode `grep -rn "aoVivo" frontend/src` e ajuste cada consumidor — `NotificationsBell.jsx` e `Dashboard.jsx` — para tratar os três estados, mostrando o indicador verde só em `"ao-vivo"` e um estado intermediário em `"reconectando"`.

- [ ] **Step 7: Verificar que compila e a suíte passa**

Run: `cd frontend && npm run build`
Expected: build sem erro.

Run: `cd backend && python -m pytest`
Expected: 75 passed.

- [ ] **Step 8: Testar a reconexão de verdade**

Suba com `Iniciar/iniciar.bat`, abra o painel como administrador e confirme o indicador em "ao vivo". Pare a janela do backend: o indicador deve virar "reconectando" em vez de morrer calado. Suba o backend de novo: dentro de alguns segundos o indicador volta a "ao vivo" e a lista de alertas se reconcilia sozinha, sem recarregar a página.

- [ ] **Step 9: Commit**

```bash
git add backend/routers/ws.py backend/tests/test_alertas_ws.py frontend/src/alerts/AlertsContext.jsx frontend/src/components/NotificationsBell.jsx frontend/src/pages/admin/Dashboard.jsx
git commit -m "fix(alertas): reconexao do WebSocket com backoff, heartbeat e reconciliacao"
```

---

### Task 10: Documentação e dependência de teste

**Files:**
- Modify: `backend/requirements-dev.txt`
- Modify: `README.md`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: tudo das tasks anteriores
- Produces: documentação alinhada ao comportamento novo

- [ ] **Step 1: Acrescentar `pytest-cov`**

Em `backend/requirements-dev.txt`, após `pytest==9.1.1`:

```
pytest-cov==7.0.0
```

Foi usado para medir a cobertura na auditoria e não constava no arquivo.

- [ ] **Step 2: Atualizar o `README.md`**

Na seção de funcionalidades, registrar que o motor FEFO nunca dispensa lote vencido, que lotes vencidos vão para quarentena rastreada (automática na farmácia, confirmada pelo enfermeiro nas casas) e que requisições de kit exigem lote que cubra o período. Na seção do app do enfermeiro, acrescentar a tela "Retirar vencidos". No Roadmap, mover os itens concluídos.

- [ ] **Step 3: Atualizar o `CLAUDE.md`**

Na seção "Estado atual", registrar a quarentena, o bloqueio de vencido no FEFO, o lock de saldo e a reconexão do WebSocket. Atualizar a contagem de testes.

- [ ] **Step 4: Rodar tudo uma última vez**

```bash
cd backend && python -m pytest
```
Expected: 75 passed.

```bash
cd frontend && npm run build
```
Expected: build sem erro.

- [ ] **Step 5: Commit**

```bash
git add backend/requirements-dev.txt README.md CLAUDE.md
git commit -m "docs: registra quarentena, bloqueio de vencido e reconexao de alertas"
```
