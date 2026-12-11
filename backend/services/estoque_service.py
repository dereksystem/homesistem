"""Lógica de negócio de movimentação de estoque, incluindo o motor FEFO.

Toda alteração de saldo passa por aqui: cada operação grava uma Movimentacao
(livro-razão imutável) e atualiza o EstoqueSaldo materializado, de forma coerente.

O chamador (router) é responsável pelo commit/rollback da sessão.
"""

from datetime import date, timedelta
from decimal import Decimal
from typing import NamedTuple

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.config import settings
from models.enums import TipoMovimentacao
from models.estoque import EstoqueSaldo, Lote, Movimentacao
from models.local import Local
from models.paciente import Paciente, Receita, ReceitaItem
from models.produto import Produto
from models.usuario import Usuario


class EstoqueError(Exception):
    """Erro de regra de negócio de estoque (ex.: saldo insuficiente)."""


class ResultadoFefo(NamedTuple):
    """Saída de uma operação FEFO."""

    movimentacoes: list["Movimentacao"]
    atendida: Decimal
    validade_curta: bool  # True se foi preciso usar lote que não cobre o período


def _dec(valor) -> Decimal:
    """Normaliza qualquer número para Decimal com 3 casas (precisão do banco)."""
    return Decimal(str(valor)).quantize(Decimal("0.001"))


def _saldo_travado(db: Session, local_id: int, lote_id: int) -> EstoqueSaldo | None:
    """Lê o saldo de (local, lote) travado E com os atributos realmente atualizados.

    `with_for_update()` sozinho não basta: o SQL é reemitido e o lock é tomado, mas
    o SQLAlchemy devolve a instância que já está no identity map SEM sobrescrever os
    atributos. Quem tivesse lido a linha antes (uma consulta sem lock, por exemplo)
    continuaria enxergando o valor pré-lock e gravaria um absoluto obsoleto —
    exatamente a baixa perdida que o lock existe para impedir. `populate_existing()`
    força a releitura dos atributos.

    O `flush()` antes é obrigatório: `populate_existing()` descarta alteração ainda
    pendente em memória (a sessão roda com autoflush=False), então uma segunda
    operação sobre o mesmo saldo na mesma transação perderia a primeira.
    """
    db.flush()
    return (
        db.query(EstoqueSaldo)
        .filter(EstoqueSaldo.estLoteId == lote_id, EstoqueSaldo.estLocalId == local_id)
        .with_for_update()
        .populate_existing()
        .first()
    )


def _ajustar_saldo(db: Session, local_id: int, lote_id: int, delta: Decimal) -> EstoqueSaldo:
    """Aplica `delta` (positivo ou negativo) ao saldo de (local, lote).

    O SELECT trava a linha para serializar ajustes concorrentes do mesmo saldo.
    """
    saldo = _saldo_travado(db, local_id, lote_id)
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
            saldo = _saldo_travado(db, local_id, lote_id)
            if saldo is None:
                # Não foi a corrida de UQ_EstoqueSaldo (ex.: FK_EstoqueSaldo_Lote
                # com lote_id inexistente) — repropaga em vez de mascarar como None.
                raise

    novo = _dec(saldo.estQuantidade) + delta
    if novo < 0:
        raise EstoqueError(
            f"Saldo insuficiente (disponível {saldo.estQuantidade}, solicitado {-delta})."
        )
    saldo.estQuantidade = novo
    return saldo


# --------------------------------------------------------------------------- #
# Operações por LOTE específico
# --------------------------------------------------------------------------- #
def registrar_entrada(
    db: Session, *, lote_id: int, local_destino_id: int, quantidade, usuario_id: int,
    obs=None, requisicao_id: int | None = None,
) -> Movimentacao:
    """Entrada de estoque (compra/NF-e/ajuste positivo) em um local."""
    q = _dec(quantidade)
    if q <= 0:
        raise EstoqueError("Quantidade deve ser maior que zero.")
    _ajustar_saldo(db, local_destino_id, lote_id, q)
    mov = Movimentacao(
        movTipo=TipoMovimentacao.ENTRADA.value,
        movLoteId=lote_id,
        movDestinoLocalId=local_destino_id,
        movQuantidade=q,
        movUsuarioId=usuario_id,
        movObs=obs,
        movRequisicaoId=requisicao_id,
    )
    db.add(mov)
    return mov


def registrar_saida(
    db: Session, *, lote_id: int, local_origem_id: int, quantidade, usuario_id: int,
    tipo: TipoMovimentacao = TipoMovimentacao.SAIDA, obs=None, requisicao_id: int | None = None,
) -> Movimentacao:
    """Saída de estoque de um lote específico (SAIDA ou BAIXA)."""
    q = _dec(quantidade)
    if q <= 0:
        raise EstoqueError("Quantidade deve ser maior que zero.")
    _ajustar_saldo(db, local_origem_id, lote_id, -q)
    mov = Movimentacao(
        movTipo=tipo.value,
        movLoteId=lote_id,
        movOrigemLocalId=local_origem_id,
        movQuantidade=q,
        movUsuarioId=usuario_id,
        movObs=obs,
        movRequisicaoId=requisicao_id,
    )
    db.add(mov)
    return mov


def registrar_transferencia(
    db: Session, *, lote_id: int, local_origem_id: int, local_destino_id: int,
    quantidade, usuario_id: int, obs=None, requisicao_id: int | None = None,
    tipo: TipoMovimentacao = TipoMovimentacao.TRANSFERENCIA,
) -> Movimentacao:
    """Transferência de um lote entre locais (Farmácia -> Casa, p.ex.)."""
    if local_origem_id == local_destino_id:
        raise EstoqueError("Origem e destino não podem ser o mesmo local.")
    q = _dec(quantidade)
    if q <= 0:
        raise EstoqueError("Quantidade deve ser maior que zero.")
    # Trava as duas linhas de saldo em ordem determinística por local_id: duas
    # transferências em sentidos opostos do mesmo lote (A->B e B->A) pegam os
    # locks na mesma sequência e não deadlocam de forma garantida.
    for local_id, delta in sorted([(local_origem_id, -q), (local_destino_id, q)]):
        _ajustar_saldo(db, local_id, lote_id, delta)
    mov = Movimentacao(
        movTipo=tipo.value,
        movLoteId=lote_id,
        movOrigemLocalId=local_origem_id,
        movDestinoLocalId=local_destino_id,
        movQuantidade=q,
        movUsuarioId=usuario_id,
        movObs=obs,
        movRequisicaoId=requisicao_id,
    )
    db.add(mov)
    return mov


def registrar_ajuste(
    db: Session, *, lote_id: int, local_id: int, quantidade, usuario_id: int, obs=None
) -> Movimentacao:
    """Ajuste de inventário. `quantidade` positiva soma, negativa subtrai."""
    q = _dec(quantidade)
    if q == 0:
        raise EstoqueError("Quantidade do ajuste não pode ser zero.")
    saldo = _ajustar_saldo(db, local_id, lote_id, q)  # noqa: F841 (valida e aplica)
    mov = Movimentacao(
        movTipo=TipoMovimentacao.AJUSTE.value,
        movLoteId=lote_id,
        movOrigemLocalId=local_id if q < 0 else None,
        movDestinoLocalId=local_id if q > 0 else None,
        movQuantidade=abs(q),
        movUsuarioId=usuario_id,
        movObs=obs,
    )
    db.add(mov)
    return mov


# --------------------------------------------------------------------------- #
# Motor FEFO — First Expire, First Out
# --------------------------------------------------------------------------- #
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


def saida_fefo(
    db: Session, *, produto_id: int, local_origem_id: int, quantidade, usuario_id: int,
    tipo: TipoMovimentacao = TipoMovimentacao.SAIDA, local_destino_id: int | None = None,
    obs=None, requisicao_id: int | None = None, parcial: bool = False,
    validade_minima: date | None = None,
) -> ResultadoFefo:
    """Consome `quantidade` de um produto priorizando os lotes que vencem antes.

    Pode gerar várias movimentações (uma por lote consumido). Usado em SAIDA,
    BAIXA e TRANSFERENCIA quando o pedido é por produto (não por lote específico).

    Se `parcial` for True, atende até o saldo disponível (sem erro) — usado em
    requisições, onde o restante vira "falta". Caso contrário, exige saldo total.

    Se `validade_minima` for informada, o motor roda em dois passes: primeiro os
    lotes que cobrem o período (validade >= validade_minima, em ordem FEFO dentro
    do grupo), depois os de validade curta. Retorna `ResultadoFefo`.
    """
    q_total = _dec(quantidade)
    if q_total <= 0:
        raise EstoqueError("Quantidade deve ser maior que zero.")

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


# --------------------------------------------------------------------------- #
# Consultas
# --------------------------------------------------------------------------- #
def saldo_por_local(db: Session, local_id: int):
    """Lista o saldo de um local com dados do lote e do produto."""
    return (
        db.query(EstoqueSaldo, Lote, Produto)
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .join(Produto, Produto.proId == Lote.lotProdutoId)
        .filter(EstoqueSaldo.estLocalId == local_id, EstoqueSaldo.estQuantidade > 0)
        .order_by(Produto.proNome.asc(), Lote.lotValidade.asc())
        .all()
    )


def alertas_validade(db: Session, dias: int = 30):
    """Lotes com saldo > 0 que vencem em até `dias` dias (ou já vencidos)."""
    limite = date.today() + timedelta(days=dias)
    return (
        db.query(EstoqueSaldo, Lote, Produto)
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .join(Produto, Produto.proId == Lote.lotProdutoId)
        .filter(EstoqueSaldo.estQuantidade > 0, Lote.lotValidade <= limite)
        .order_by(Lote.lotValidade.asc())
        .all()
    )


# --------------------------------------------------------------------------- #
# Casa do paciente (Local satélite) e baixa por administração
# --------------------------------------------------------------------------- #
def local_satelite_do_paciente(db: Session, paciente_id: int) -> Local:
    """Retorna o almoxarifado satélite (Casa) ativo do paciente."""
    casa = (
        db.query(Local)
        .filter(
            Local.locTipo == "SATELITE",
            Local.locPacienteId == paciente_id,
            Local.locAtivo == True,  # noqa: E712 (comparação com coluna BOOLEAN)
        )
        .first()
    )
    if casa is None:
        raise EstoqueError("Paciente não possui Casa (almoxarifado satélite) cadastrada.")
    return casa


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


def garantir_casa_do_paciente(db: Session, paciente_id: int) -> Local:
    """Retorna a Casa (satélite) do paciente, criando-a se ainda não existir.

    Usado no cadastro do paciente e na criação de requisições, para que todo
    paciente tenha automaticamente seu almoxarifado satélite.
    """
    casa = (
        db.query(Local)
        .filter(
            Local.locTipo == "SATELITE",
            Local.locPacienteId == paciente_id,
            Local.locAtivo == True,  # noqa: E712
        )
        .first()
    )
    if casa is not None:
        return casa
    pac = db.get(Paciente, paciente_id)
    if pac is None:
        raise EstoqueError("Paciente não encontrado.")
    casa = Local(
        locNome=f"Casa {pac.pacNome}",
        locTipo="SATELITE",
        locPacienteId=paciente_id,
        locAtivo=True,
    )
    db.add(casa)
    db.flush()
    return casa


def baixa_administracao(
    db: Session, *, paciente_id: int, produto_id: int, quantidade, usuario_id: int, obs=None
) -> list[Movimentacao]:
    """Baixa de estoque da Casa do paciente ao confirmar administração (BAIXA FEFO)."""
    casa = local_satelite_do_paciente(db, paciente_id)
    resultado = saida_fefo(
        db,
        produto_id=produto_id,
        local_origem_id=casa.locId,
        quantidade=quantidade,
        usuario_id=usuario_id,
        tipo=TipoMovimentacao.BAIXA,
        obs=obs or "Baixa por administração",
    )
    return resultado.movimentacoes


def baixa_perda(
    db: Session, *, paciente_id: int, produto_id: int, quantidade, usuario_id: int, obs=None
) -> list[Movimentacao]:
    """Baixa de estoque da Casa por perda de dosagem (movTipo PERDA, FEFO)."""
    casa = local_satelite_do_paciente(db, paciente_id)
    resultado = saida_fefo(
        db,
        produto_id=produto_id,
        local_origem_id=casa.locId,
        quantidade=quantidade,
        usuario_id=usuario_id,
        tipo=TipoMovimentacao.PERDA,
        obs=obs or "Perda de dosagem",
    )
    return resultado.movimentacoes


# --------------------------------------------------------------------------- #
# Estoque mínimo sugerido a partir da receita (consumo diário x dias de cobertura)
# --------------------------------------------------------------------------- #
def estoque_minimo_paciente(db: Session, paciente_id: int) -> list[dict]:
    """Para cada produto receitado ao paciente, calcula o mínimo sugerido e o saldo na Casa.

    minimo = soma(consumo diário das receitas ativas) x dias_cobertura_estoque.
    Retorna também `abaixo` (saldo < mínimo) e `sugestaoRepor`.
    """
    casa = local_satelite_do_paciente(db, paciente_id)
    dias = settings.dias_cobertura_estoque

    consumos = (
        db.query(
            ReceitaItem.rciProdutoId,
            func.sum(ReceitaItem.rciConsumoDiario).label("consumo"),
        )
        .join(Receita, Receita.recId == ReceitaItem.rciReceitaId)
        .filter(
            Receita.recPacienteId == paciente_id,
            Receita.recAtivo == True,  # noqa: E712
            ReceitaItem.rciConsumoDiario.isnot(None),
        )
        .group_by(ReceitaItem.rciProdutoId)
        .all()
    )

    itens: list[dict] = []
    for produto_id, consumo in consumos:
        consumo_diario = _dec(consumo or 0)
        if consumo_diario <= 0:
            continue
        minimo = consumo_diario * dias
        saldo = _dec(
            db.query(func.coalesce(func.sum(EstoqueSaldo.estQuantidade), 0))
            .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
            .filter(EstoqueSaldo.estLocalId == casa.locId, Lote.lotProdutoId == produto_id)
            .scalar()
            or 0
        )
        produto = db.get(Produto, produto_id)
        falta = minimo - saldo
        itens.append(
            {
                "produtoId": produto_id,
                "produtoNome": produto.proNome if produto else None,
                "consumoDiario": float(consumo_diario),
                "minimoSugerido": float(minimo),
                "saldo": float(saldo),
                "abaixo": saldo < minimo,
                "sugestaoRepor": float(falta if falta > 0 else Decimal("0")),
            }
        )
    itens.sort(key=lambda i: (not i["abaixo"], i["produtoNome"] or ""))
    return itens


def estoque_paciente(db: Session, paciente_id: int) -> dict:
    """Estoque atual na Casa do paciente: por produto, com lotes/validade e o sinal
    de estoque mínimo (da receita). Inclui produtos receitados sem saldo (total 0)."""
    casa = local_satelite_do_paciente(db, paciente_id)
    hoje = date.today()

    por_produto: dict[int, dict] = {}
    for saldo, lote, produto in saldo_por_local(db, casa.locId):
        item = por_produto.setdefault(
            produto.proId,
            {"produtoId": produto.proId, "produtoNome": produto.proNome, "total": 0.0, "lotes": []},
        )
        q = float(saldo.estQuantidade)
        item["total"] += q
        item["lotes"].append(
            {
                "loteNumero": lote.lotNumero,
                "validade": str(lote.lotValidade),
                "quantidade": q,
                "diasParaVencer": (lote.lotValidade - hoje).days,
            }
        )

    # Cruza com o mínimo sugerido pela receita (e adiciona receitados sem saldo).
    for minimo in estoque_minimo_paciente(db, paciente_id):
        item = por_produto.get(minimo["produtoId"])
        if item is None:
            item = {
                "produtoId": minimo["produtoId"], "produtoNome": minimo["produtoNome"],
                "total": 0.0, "lotes": [],
            }
            por_produto[minimo["produtoId"]] = item
        item["minimoSugerido"] = minimo["minimoSugerido"]
        item["abaixo"] = minimo["abaixo"]

    itens = []
    for item in por_produto.values():
        item.setdefault("minimoSugerido", None)
        item.setdefault("abaixo", False)
        item["lotes"].sort(key=lambda lote: lote["validade"])
        itens.append(item)
    itens.sort(key=lambda i: (not i["abaixo"], i["produtoNome"] or ""))
    return {"casaId": casa.locId, "casaNome": casa.locNome, "itens": itens}


def administracoes_paciente(db: Session, paciente_id: int, limite: int = 100) -> list[dict]:
    """Histórico de administrações (baixas) na Casa do paciente."""
    casa = local_satelite_do_paciente(db, paciente_id)
    linhas = (
        db.query(Movimentacao, Lote, Produto, Usuario)
        .join(Lote, Lote.lotId == Movimentacao.movLoteId)
        .join(Produto, Produto.proId == Lote.lotProdutoId)
        .join(Usuario, Usuario.usuId == Movimentacao.movUsuarioId)
        .filter(
            Movimentacao.movTipo == TipoMovimentacao.BAIXA.value,
            Movimentacao.movOrigemLocalId == casa.locId,
        )
        .order_by(Movimentacao.movDataHora.desc())
        .limit(limite)
        .all()
    )
    return [
        {
            "movId": mov.movId,
            "produtoNome": prod.proNome,
            "loteNumero": lote.lotNumero,
            "quantidade": float(mov.movQuantidade),
            "dataHora": str(mov.movDataHora),
            "usuario": usuario.usuNome,
        }
        for mov, lote, prod, usuario in linhas
    ]


# --------------------------------------------------------------------------- #
# Quarentena de lote vencido
# --------------------------------------------------------------------------- #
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


def procedencia_da_quarentena(db: Session, quarentena_id: int) -> dict[int, list[dict]]:
    """Por lote, quanto cada local de origem mandou para a quarentena.

    Sai direto do livro-razão: todo bloqueio grava `movOrigemLocalId`. É o que faz
    de `saldo_por_local(quarentena)` um relatório de descarte com procedência —
    a razão de a quarentena ser um Local global e não um status do lote.
    """
    linhas = (
        db.query(
            Movimentacao.movLoteId,
            Movimentacao.movOrigemLocalId,
            Local.locNome,
            func.sum(Movimentacao.movQuantidade).label("quantidade"),
        )
        .join(Local, Local.locId == Movimentacao.movOrigemLocalId)
        .filter(
            Movimentacao.movTipo == TipoMovimentacao.BLOQUEIO.value,
            Movimentacao.movDestinoLocalId == quarentena_id,
        )
        .group_by(Movimentacao.movLoteId, Movimentacao.movOrigemLocalId, Local.locNome)
        .order_by(Local.locNome.asc())
        .all()
    )
    por_lote: dict[int, list[dict]] = {}
    for lote_id, local_id, local_nome, quantidade in linhas:
        por_lote.setdefault(lote_id, []).append(
            {"localId": local_id, "localNome": local_nome, "quantidade": float(quantidade)}
        )
    return por_lote


def enviar_para_quarentena(
    db: Session, *, local_origem_id: int, lote_id: int, quantidade=None, usuario_id: int, obs=None
) -> Movimentacao:
    """Move um lote vencido do local de origem para a quarentena global.

    `quantidade=None` significa "todo o saldo do lote no local", lido já sob lock.
    É o que a varredura usa: repassar um número lido antes do lock faria o serviço
    gravar um saldo calculado a partir de leitura obsoleta, apagando o que outra
    transação tivesse commitado nesse intervalo.
    """
    lote = db.get(Lote, lote_id)
    if lote is None:
        raise EstoqueError("Lote não encontrado.")
    if lote.lotValidade >= date.today():
        raise EstoqueError("Só é possível bloquear lote vencido.")
    if quantidade is None:
        # Trava a origem antes de decidir o quanto mover. Toda quarentena segue a
        # ordem origem -> quarentena, e nada mais trava a quarentena, então não há
        # ciclo possível com a ordenação de `registrar_transferencia`.
        saldo = _saldo_travado(db, local_origem_id, lote_id)
        if saldo is None or _dec(saldo.estQuantidade) <= 0:
            raise EstoqueError("Não há saldo deste lote no local de origem.")
        quantidade = _dec(saldo.estQuantidade)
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
