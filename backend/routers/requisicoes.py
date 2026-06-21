"""Requisições (Central -> Casa do Paciente) e baixa por administração."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import (
    enfermeiro_autorizado_paciente,
    get_current_user,
    require_perfil,
)
from core.database import get_db
from models.alerta import Alerta
from models.enums import NivelUrgencia, Perfil, StatusRequisicao
from models.usuario import Usuario
from schemas.requisicao import (
    AdministracaoIn,
    RecebimentoIn,
    RecusaIn,
    RequisicaoCreate,
    RequisicaoOut,
)
from services import estoque_service, requisicao_service
from services.estoque_service import EstoqueError
from services.requisicao_service import RequisicaoError, RequisicaoNaoEncontrada
from services.ws_manager import gerenciador

router = APIRouter(prefix="/requisicoes", tags=["Requisições"])

_qualquer = get_current_user
_farmacia = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)
_enfermeiro = require_perfil(Perfil.ADMINISTRADOR, Perfil.ENFERMEIRO)


def _tratar(db: Session, fn):
    """Executa uma transição, traduzindo erros de negócio em HTTP e commitando."""
    try:
        req = fn()
        db.commit()
        db.refresh(req)
        return req
    except RequisicaoNaoEncontrada as e:
        db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))
    except (RequisicaoError, EstoqueError) as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


def _broadcast_ultimo_alerta(db: Session, req_id: int) -> None:
    """Emite, via WebSocket, o alerta mais recente da requisição (tempo real)."""
    alerta = (
        db.query(Alerta)
        .filter(Alerta.aleRequisicaoId == req_id)
        .order_by(Alerta.aleId.desc())
        .first()
    )
    if alerta:
        gerenciador.broadcast(
            {
                "aleId": alerta.aleId,
                "aleTipo": alerta.aleTipo,
                "aleRequisicaoId": alerta.aleRequisicaoId,
                "aleMensagem": alerta.aleMensagem,
                "aleLido": alerta.aleLido,
                "aleDestinoPerfil": alerta.aleDestinoPerfil,
            }
        )


# --------------------------------------------------------------------------- #
# Consultas
# --------------------------------------------------------------------------- #
@router.get("", response_model=list[RequisicaoOut], dependencies=[Depends(_qualquer)])
def listar(status_req: str | None = None, paciente_id: int | None = None,
           db: Session = Depends(get_db)):
    return requisicao_service.listar(db, status=status_req, paciente_id=paciente_id)


@router.get("/{req_id}", response_model=RequisicaoOut, dependencies=[Depends(_qualquer)])
def obter(req_id: int, db: Session = Depends(get_db)):
    from models.requisicao import Requisicao

    req = db.get(Requisicao, req_id)
    if req is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Requisição não encontrada.")
    return req


# --------------------------------------------------------------------------- #
# Ciclo de vida
# --------------------------------------------------------------------------- #
@router.post("", response_model=RequisicaoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_enfermeiro)])
def criar(dados: RequisicaoCreate, db: Session = Depends(get_db),
          usuario: Usuario = Depends(get_current_user)):
    """Enfermeiro cria a requisição (status PEDIDO)."""
    if not enfermeiro_autorizado_paciente(db, usuario, dados.paciente_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não está vinculado a este paciente.")
    req = _tratar(
        db,
        lambda: requisicao_service.criar_requisicao(
            db,
            paciente_id=dados.paciente_id,
            itens=[i.model_dump() for i in dados.itens],
            usuario_id=usuario.usuId,
            urgencia=dados.urgencia,
        ),
    )
    if req.reqNivelUrgencia == NivelUrgencia.EMERGENCIA.value:
        _broadcast_ultimo_alerta(db, req.reqId)
    return req


@router.post("/{req_id}/separar", response_model=RequisicaoOut, dependencies=[Depends(_farmacia)])
def separar(req_id: int, db: Session = Depends(get_db),
            usuario: Usuario = Depends(get_current_user)):
    """Farmácia confere/coleta por FEFO (PEDIDO -> SEPARADO); estoque vai a trânsito."""
    return _tratar(db, lambda: requisicao_service.separar(db, req_id, usuario.usuId))


@router.post("/{req_id}/enviar", response_model=RequisicaoOut, dependencies=[Depends(_farmacia)])
def enviar(req_id: int, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_current_user)):
    """Despacha o pedido já separado (SEPARADO -> ENVIADO)."""
    return _tratar(db, lambda: requisicao_service.enviar(db, req_id, usuario.usuId))


@router.post("/{req_id}/entregar", response_model=RequisicaoOut, dependencies=[Depends(_enfermeiro)])
def entregar(req_id: int, db: Session = Depends(get_db)):
    """ENVIADO -> ENTREGUE (chegou na casa do paciente)."""
    return _tratar(db, lambda: requisicao_service.marcar_entregue(db, req_id))


@router.post("/{req_id}/confirmar", response_model=RequisicaoOut, dependencies=[Depends(_enfermeiro)])
def confirmar(req_id: int, db: Session = Depends(get_db),
              usuario: Usuario = Depends(get_current_user)):
    """Confirmação simples: recebe tudo que foi enviado (credita a Casa)."""
    req = _tratar(db, lambda: requisicao_service.confirmar(db, req_id, usuario.usuId))
    if req.reqStatus == StatusRequisicao.CONFIRMADO_COM_FALTA.value:
        _broadcast_ultimo_alerta(db, req.reqId)
    return req


@router.post("/{req_id}/receber", response_model=RequisicaoOut, dependencies=[Depends(_enfermeiro)])
def receber(req_id: int, dados: RecebimentoIn, db: Session = Depends(get_db),
            usuario: Usuario = Depends(get_current_user)):
    """Recebimento item a item: credita a Casa com a quantidade recebida de cada produto."""
    recebimentos = {i.produto_id: i.quantidade_recebida for i in dados.itens}
    req = _tratar(db, lambda: requisicao_service.receber(db, req_id, recebimentos, usuario.usuId))
    if req.reqStatus == StatusRequisicao.CONFIRMADO_COM_FALTA.value:
        _broadcast_ultimo_alerta(db, req.reqId)
    return req


@router.post("/{req_id}/recusar", response_model=RequisicaoOut, dependencies=[Depends(_enfermeiro)])
def recusar(req_id: int, dados: RecusaIn | None = None, db: Session = Depends(get_db),
            usuario: Usuario = Depends(get_current_user)):
    """Recusa e estorna o estoque transferido (-> RECUSADO)."""
    motivo = dados.motivo if dados else None
    return _tratar(db, lambda: requisicao_service.recusar(db, req_id, usuario.usuId, motivo))


# --------------------------------------------------------------------------- #
# Baixa por administração (enfermeiro)
# --------------------------------------------------------------------------- #
@router.post("/administracao", status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_enfermeiro)])
def administrar(dados: AdministracaoIn, db: Session = Depends(get_db),
                usuario: Usuario = Depends(get_current_user)):
    """Confirma administração de medicamento: baixa FEFO no estoque da Casa."""
    if not enfermeiro_autorizado_paciente(db, usuario, dados.paciente_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não está vinculado a este paciente.")
    try:
        movs = estoque_service.baixa_administracao(
            db, paciente_id=dados.paciente_id, produto_id=dados.produto_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId, obs=dados.obs,
        )
        db.commit()
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    return {"baixas": len(movs), "movimentacoes": [m.movId for m in movs]}
