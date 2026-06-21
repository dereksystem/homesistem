"""Máquina de estados da Requisição (Central -> Casa do Paciente) + alertas.

Transições válidas:
  PEDIDO    --enviar-->    ENVIADO     (FEFO: transfere Central->Casa, parcial = falta)
  ENVIADO   --entregar-->  ENTREGUE
  ENTREGUE  --confirmar--> CONFIRMADO | CONFIRMADO_COM_FALTA (alerta à Coordenação)
  ENVIADO/ENTREGUE --recusar--> RECUSADO  (estorna o estoque transferido)

O commit/rollback é responsabilidade do router.
"""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from models.alerta import Alerta
from models.enums import NivelUrgencia, StatusRequisicao, TipoMovimentacao
from models.local import Local
from models.requisicao import Requisicao, RequisicaoItem
from services import estoque_service
from services.estoque_service import EstoqueError


class RequisicaoError(Exception):
    """Erro de regra de negócio / transição inválida da requisição."""


class RequisicaoNaoEncontrada(Exception):
    """Requisição inexistente."""


# Transições permitidas (origem -> destinos válidos).
_TRANSICOES = {
    StatusRequisicao.PEDIDO: {StatusRequisicao.ENVIADO, StatusRequisicao.RECUSADO},
    StatusRequisicao.ENVIADO: {StatusRequisicao.ENTREGUE, StatusRequisicao.RECUSADO},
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


# --------------------------------------------------------------------------- #
# Criação (enfermeiro)
# --------------------------------------------------------------------------- #
def criar_requisicao(
    db: Session, *, paciente_id: int, itens: list[dict], usuario_id: int,
    urgencia: NivelUrgencia = NivelUrgencia.PADRAO,
) -> Requisicao:
    """Cria a requisição (status PEDIDO). `itens` = [{produto_id, quantidade}]."""
    if not itens:
        raise RequisicaoError("A requisição precisa de ao menos um item.")
    casa = estoque_service.local_satelite_do_paciente(db, paciente_id)

    req = Requisicao(
        reqLocalDestinoId=casa.locId,
        reqPacienteId=paciente_id,
        reqStatus=StatusRequisicao.PEDIDO.value,
        reqNivelUrgencia=urgencia.value,
        reqUsuarioSolicitanteId=usuario_id,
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

    # Urgência máxima gera alerta imediato à Coordenação (WebSocket vem na Fase 5).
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
# Envio (farmácia separa via FEFO)
# --------------------------------------------------------------------------- #
def enviar(db: Session, req_id: int, usuario_id: int) -> Requisicao:
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.ENVIADO)
    central = _local_central(db)

    for item in req.itens:
        # Atende o máximo disponível (parcial); o restante vira falta.
        _, atendida = estoque_service.saida_fefo(
            db,
            produto_id=item.rqiProdutoId,
            local_origem_id=central.locId,
            quantidade=item.rqiQtdeSolicitada,
            usuario_id=usuario_id,
            tipo=TipoMovimentacao.TRANSFERENCIA,
            local_destino_id=req.reqLocalDestinoId,
            requisicao_id=req.reqId,
            parcial=True,
            obs=f"Separação requisição #{req.reqId}",
        )
        item.rqiQtdeAtendida = atendida

    req.reqStatus = StatusRequisicao.ENVIADO.value
    req.reqDataEnvio = _agora()
    db.flush()
    return req


# --------------------------------------------------------------------------- #
# Entrega e confirmação (enfermeiro)
# --------------------------------------------------------------------------- #
def marcar_entregue(db: Session, req_id: int) -> Requisicao:
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.ENTREGUE)
    req.reqStatus = StatusRequisicao.ENTREGUE.value
    req.reqDataEntrega = _agora()
    db.flush()
    return req


def confirmar(db: Session, req_id: int) -> Requisicao:
    """Confirma o recebimento. Detecta falta automaticamente (atendida < solicitada)."""
    req = _carregar(db, req_id)
    tem_falta = any(Decimal(str(i.rqiFalta or 0)) > 0 for i in req.itens)
    novo = StatusRequisicao.CONFIRMADO_COM_FALTA if tem_falta else StatusRequisicao.CONFIRMADO
    _validar_transicao(req, novo)
    req.reqStatus = novo.value

    if tem_falta:
        faltas = ", ".join(
            f"produto {i.rqiProdutoId}: falta {i.rqiFalta}"
            for i in req.itens
            if Decimal(str(i.rqiFalta or 0)) > 0
        )
        db.add(
            Alerta(
                aleTipo="CONFIRMADO_COM_FALTA",
                aleRequisicaoId=req.reqId,
                aleMensagem=f"Requisição #{req.reqId} confirmada com falta ({faltas}).",
                aleDestinoPerfil="ADMINISTRADOR",
            )
        )
    db.flush()
    return req


def recusar(db: Session, req_id: int, usuario_id: int, motivo: str | None = None) -> Requisicao:
    """Recusa a requisição e estorna ao estoque central o que havia sido transferido."""
    req = _carregar(db, req_id)
    _validar_transicao(req, StatusRequisicao.RECUSADO)
    central = _local_central(db)

    # Estorna (Casa -> Central) o que foi efetivamente enviado de cada item.
    for item in req.itens:
        atendida = Decimal(str(item.rqiQtdeAtendida or 0))
        if atendida > 0:
            try:
                estoque_service.saida_fefo(
                    db,
                    produto_id=item.rqiProdutoId,
                    local_origem_id=req.reqLocalDestinoId,
                    quantidade=atendida,
                    usuario_id=usuario_id,
                    tipo=TipoMovimentacao.TRANSFERENCIA,
                    local_destino_id=central.locId,
                    requisicao_id=req.reqId,
                    parcial=True,
                    obs=f"Estorno recusa requisição #{req.reqId}",
                )
            except EstoqueError:
                # Se o estoque da Casa já foi baixado (administração), não estorna.
                pass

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
