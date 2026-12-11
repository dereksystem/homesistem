"""Máquina de estados da Requisição (Central -> Casa do Paciente) + alertas.

Modelo "em trânsito" (3 quantidades por item):
  solicitada (enfermeiro) -> enviada (farmácia separa/FEFO) -> recebida (enfermeiro confere)

Transições:
  PEDIDO    --enviar-->     ENVIADO    (SAÍDA da Central; estoque fica em trânsito)
  ENVIADO   --entregar-->   ENTREGUE   (opcional: chegou, aguardando conferência)
  ENVIADO/ENTREGUE --receber/confirmar--> CONFIRMADO | CONFIRMADO_COM_FALTA
        (credita a Casa com o que foi recebido, nos lotes enviados; falta -> alerta)
  ENVIADO/ENTREGUE --recusar--> RECUSADO  (estorna o que está em trânsito para a Central)

O commit/rollback é responsabilidade do router.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from models.alerta import Alerta
from models.enums import NivelUrgencia, StatusRequisicao, TipoMovimentacao
from models.estoque import Lote, Movimentacao
from models.local import Local
from models.requisicao import Requisicao, RequisicaoItem
from services import estoque_service
from services.estoque_service import EstoqueError, _dec


class RequisicaoError(Exception):
    """Erro de regra de negócio / transição inválida da requisição."""


class RequisicaoNaoEncontrada(Exception):
    """Requisição inexistente."""


_TRANSICOES = {
    StatusRequisicao.PEDIDO: {StatusRequisicao.SEPARADO, StatusRequisicao.RECUSADO},
    StatusRequisicao.SEPARADO: {StatusRequisicao.ENVIADO, StatusRequisicao.RECUSADO},
    StatusRequisicao.ENVIADO: {
        StatusRequisicao.ENTREGUE,
        StatusRequisicao.CONFIRMADO,
        StatusRequisicao.CONFIRMADO_COM_FALTA,
        StatusRequisicao.RECUSADO,
    },
    StatusRequisicao.ENTREGUE: {
        StatusRequisicao.CONFIRMADO,
        StatusRequisicao.CONFIRMADO_COM_FALTA,
        StatusRequisicao.RECUSADO,
    },
}


def _agora() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _carregar(db: Session, req_id: int) -> Requisicao:
    req = db.get(Requisicao, req_id)
    if req is None:
        raise RequisicaoNaoEncontrada(f"Requisição {req_id} não encontrada.")
    return req


def _validar_transicao(req: Requisicao, novo: StatusRequisicao) -> None:
    atual = StatusRequisicao(req.reqStatus)
    if novo not in _TRANSICOES.get(atual, set()):
        raise RequisicaoError(f"Transição inválida: {atual.value} -> {novo.value}.")


def _local_central(db: Session) -> Local:
    central = (
        db.query(Local)
        .filter(Local.locTipo == "CENTRAL", Local.locAtivo == True)  # noqa: E712
        .first()
    )
    if central is None:
        raise RequisicaoError("Nenhuma Farmácia Central cadastrada.")
    return central


def _lotes_em_transito(db: Session, req_id: int, produto_id: int):
    """Lotes ainda em trânsito (enviados − recebidos/estornados) de um produto.

    Calculado pelas movimentações da requisição: SAÍDA soma (saiu da Central),
    ENTRADA subtrai (recebido na Casa ou estornado). Ordena por validade (FEFO).
    """
    movs = (
        db.query(Movimentacao, Lote)
        .join(Lote, Lote.lotId == Movimentacao.movLoteId)
        .filter(
            Movimentacao.movRequisicaoId == req_id,
            Lote.lotProdutoId == produto_id,
            Movimentacao.movTipo.in_(
                [TipoMovimentacao.SAIDA.value, TipoMovimentacao.ENTRADA.value]
            ),
        )
        .all()
    )
    por_lote: dict[int, dict] = {}
    for mov, lote in movs:
        registro = por_lote.setdefault(lote.lotId, {"qtd": Decimal("0"), "validade": lote.lotValidade})
        if mov.movTipo == TipoMovimentacao.SAIDA.value:
            registro["qtd"] += _dec(mov.movQuantidade)
        else:
            registro["qtd"] -= _dec(mov.movQuantidade)
    disponiveis = [
        (lote_id, r["qtd"], r["validade"]) for lote_id, r in por_lote.items() if r["qtd"] > 0
    ]
    disponiveis.sort(key=lambda x: (x[2], x[0]))
    return disponiveis


# --------------------------------------------------------------------------- #
# Criação (enfermeiro)
# --------------------------------------------------------------------------- #
def criar_requisicao(
    db: Session, *, paciente_id: int, itens: list[dict], usuario_id: int,
    urgencia: NivelUrgencia = NivelUrgencia.PADRAO, cobertura_dias: int | None = None,
) -> Requisicao:
    """Cria a requisição (status PEDIDO). `itens` = [{produto_id, quantidade}]."""
    if not itens:
        raise RequisicaoError("A requisição precisa de ao menos um item.")
    casa = estoque_service.garantir_casa_do_paciente(db, paciente_id)

    req = Requisicao(
        reqLocalDestinoId=casa.locId,
        reqPacienteId=paciente_id,
        reqStatus=StatusRequisicao.PEDIDO.value,
        reqNivelUrgencia=urgencia.value,
        reqUsuarioSolicitanteId=usuario_id,
        reqCoberturaDias=cobertura_dias,
    )
    db.add(req)
    db.flush()

    for item in itens:
        db.add(
            RequisicaoItem(
                rqiRequisicaoId=req.reqId,
                rqiProdutoId=item["produto_id"],
                rqiQtdeSolicitada=Decimal(str(item["quantidade"])),
            )
        )

    if urgencia == NivelUrgencia.EMERGENCIA:
        db.add(
            Alerta(
                aleTipo="EMERGENCIA",
                aleRequisicaoId=req.reqId,
                aleMensagem=f"Requisição de EMERGÊNCIA #{req.reqId} aguardando separação.",
                aleDestinoPerfil="FARMACEUTICO",
            )
        )
    db.flush()
    return req


# --------------------------------------------------------------------------- #
# Separação (farmácia coleta via FEFO -> em trânsito) e Envio (despacho)
# --------------------------------------------------------------------------- #
def separar(db: Session, req_id: int, usuario_id: int) -> Requisicao:
    """Confere/coleta o pedido: SAÍDA FEFO da Central (estoque vai a trânsito)."""
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.SEPARADO)
    central = _local_central(db)

    # Cobertura exigida: a requisição precisa durar até o próximo envio.
    # NULL (pedido avulso ou prescrição permanente) = sem exigência.
    validade_minima = (
        date.today() + timedelta(days=req.reqCoberturaDias)
        if req.reqCoberturaDias
        else None
    )
    houve_validade_curta = False

    # Ordem determinística por produto: duas requisições com produtos em comum
    # tomam os locks na mesma sequência e não se enroscam em deadlock.
    for item in sorted(req.itens, key=lambda i: i.rqiProdutoId):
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
        if resultado.validade_curta:
            houve_validade_curta = True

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

    req.reqStatus = StatusRequisicao.SEPARADO.value
    db.flush()
    return req


def enviar(db: Session, req_id: int, usuario_id: int) -> Requisicao:
    """Despacha o pedido já separado (SEPARADO -> ENVIADO)."""
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.ENVIADO)
    req.reqStatus = StatusRequisicao.ENVIADO.value
    req.reqDataEnvio = _agora()
    db.flush()
    return req


def marcar_entregue(db: Session, req_id: int) -> Requisicao:
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.ENTREGUE)
    req.reqStatus = StatusRequisicao.ENTREGUE.value
    req.reqDataEntrega = _agora()
    db.flush()
    return req


# --------------------------------------------------------------------------- #
# Recebimento (enfermeiro confere e credita a Casa)
# --------------------------------------------------------------------------- #
def _aplicar_recebimento(
    db: Session, req: Requisicao, recebidos: dict[int, Decimal], usuario_id: int
) -> None:
    """Credita a Casa com o recebido por produto, usando os lotes em trânsito (FEFO)."""
    for item in req.itens:
        recebida = _dec(recebidos.get(item.rqiProdutoId, 0))
        enviada = _dec(item.rqiQtdeEnviada)
        if recebida < 0:
            raise RequisicaoError("Quantidade recebida não pode ser negativa.")
        if recebida > enviada:
            raise RequisicaoError(
                f"Recebido ({recebida}) não pode ser maior que o enviado ({enviada})."
            )
        restante = recebida
        for lote_id, disponivel, _validade in _lotes_em_transito(db, req.reqId, item.rqiProdutoId):
            if restante <= 0:
                break
            usar = min(disponivel, restante)
            estoque_service.registrar_entrada(
                db,
                lote_id=lote_id,
                local_destino_id=req.reqLocalDestinoId,
                quantidade=usar,
                usuario_id=usuario_id,
                requisicao_id=req.reqId,
                obs=f"Recebimento requisição #{req.reqId}",
            )
            restante -= usar
        item.rqiQtdeRecebida = recebida


def _finalizar(db: Session, req: Requisicao) -> None:
    """Define CONFIRMADO/CONFIRMADO_COM_FALTA e gera alerta se houver falta."""
    def falta(item: RequisicaoItem) -> Decimal:
        return _dec(item.rqiQtdeSolicitada) - _dec(item.rqiQtdeRecebida)

    tem_falta = any(falta(i) > 0 for i in req.itens)
    novo = (
        StatusRequisicao.CONFIRMADO_COM_FALTA if tem_falta else StatusRequisicao.CONFIRMADO
    )
    _validar_transicao(req, novo)
    req.reqStatus = novo.value

    if tem_falta:
        detalhe = ", ".join(
            f"produto {i.rqiProdutoId}: falta {falta(i)}" for i in req.itens if falta(i) > 0
        )
        db.add(
            Alerta(
                aleTipo="CONFIRMADO_COM_FALTA",
                aleRequisicaoId=req.reqId,
                aleMensagem=f"Requisição #{req.reqId} confirmada com falta ({detalhe}).",
                aleDestinoPerfil="ADMINISTRADOR",
            )
        )
    db.flush()


def receber(db: Session, req_id: int, recebimentos: dict[int, float], usuario_id: int) -> Requisicao:
    """Recebimento item a item: `recebimentos` = {produto_id: quantidade_recebida}."""
    req = _carregar(db, req_id)
    if StatusRequisicao(req.reqStatus) not in (StatusRequisicao.ENVIADO, StatusRequisicao.ENTREGUE):
        raise RequisicaoError("Só é possível receber requisições enviadas/entregues.")
    recebidos = {int(k): _dec(v) for k, v in recebimentos.items()}
    _aplicar_recebimento(db, req, recebidos, usuario_id)
    _finalizar(db, req)
    return req


def confirmar(db: Session, req_id: int, usuario_id: int) -> Requisicao:
    """Confirmação simples: recebe tudo que foi enviado (recebida = enviada)."""
    req = _carregar(db, req_id)
    recebidos = {i.rqiProdutoId: _dec(i.rqiQtdeEnviada) for i in req.itens}
    _aplicar_recebimento(db, req, recebidos, usuario_id)
    _finalizar(db, req)
    return req


def recusar(db: Session, req_id: int, usuario_id: int, motivo: str | None = None) -> Requisicao:
    """Recusa a requisição e estorna ao estoque central o que está em trânsito."""
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.RECUSADO)
    central = _local_central(db)

    for item in req.itens:
        for lote_id, disponivel, _validade in _lotes_em_transito(db, req.reqId, item.rqiProdutoId):
            estoque_service.registrar_entrada(
                db,
                lote_id=lote_id,
                local_destino_id=central.locId,
                quantidade=disponivel,
                usuario_id=usuario_id,
                requisicao_id=req.reqId,
                obs=f"Estorno recusa requisição #{req.reqId}",
            )

    req.reqStatus = StatusRequisicao.RECUSADO.value
    db.flush()
    return req


# --------------------------------------------------------------------------- #
# Consultas
# --------------------------------------------------------------------------- #
def listar(db: Session, status: str | None = None, paciente_id: int | None = None):
    query = db.query(Requisicao)
    if status:
        query = query.filter(Requisicao.reqStatus == status)
    if paciente_id:
        query = query.filter(Requisicao.reqPacienteId == paciente_id)
    return query.order_by(Requisicao.reqDataSolicitacao.desc()).all()
