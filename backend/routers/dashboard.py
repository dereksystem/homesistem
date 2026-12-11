"""Resumo agregado para o Dashboard do painel administrativo."""

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from auth.dependencies import require_perfil
from core.database import get_db
from models.alerta import Alerta
from models.enums import Perfil
from models.estoque import EstoqueSaldo
from models.local import Local
from models.paciente import Paciente
from models.requisicao import Requisicao

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

_coordenacao = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


def _soma_estoque(db: Session, tipo_local: str) -> float:
    valor = (
        db.query(func.coalesce(func.sum(EstoqueSaldo.estQuantidade), 0))
        .join(Local, Local.locId == EstoqueSaldo.estLocalId)
        .filter(Local.locTipo == tipo_local)
        .scalar()
    )
    return float(valor or 0)


@router.get("/resumo", dependencies=[Depends(_coordenacao)])
def resumo(db: Session = Depends(get_db)):
    """Cards do dashboard: estoque na farmácia, nas casas, em trânsito, etc."""
    abertas = ("PEDIDO", "SEPARADO", "ENVIADO", "ENTREGUE")
    return {
        "itensFarmacia": _soma_estoque(db, "CENTRAL"),
        "nasCasas": _soma_estoque(db, "SATELITE"),
        "emTransito": db.query(func.count(Requisicao.reqId))
        .filter(Requisicao.reqStatus.in_(("SEPARADO", "ENVIADO")))
        .scalar(),
        "numPacientes": db.query(func.count(Paciente.pacId))
        .filter(Paciente.pacAtivo == True)  # noqa: E712
        .scalar(),
        "requisicoesAbertas": db.query(func.count(Requisicao.reqId))
        .filter(Requisicao.reqStatus.in_(abertas))
        .scalar(),
        "alertasNaoLidos": db.query(func.count(Alerta.aleId))
        .filter(Alerta.aleLido == False)  # noqa: E712
        .scalar(),
    }
