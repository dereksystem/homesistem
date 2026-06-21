"""Alertas para a Coordenação (Administrador/Farmacêutico)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import require_perfil
from core.database import get_db
from models.alerta import Alerta
from models.enums import Perfil
from schemas.alerta import AlertaOut

router = APIRouter(prefix="/alertas", tags=["Alertas"])

_coordenacao = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("", response_model=list[AlertaOut], dependencies=[Depends(_coordenacao)])
def listar(apenas_nao_lidos: bool = False, db: Session = Depends(get_db)):
    query = db.query(Alerta)
    if apenas_nao_lidos:
        query = query.filter(Alerta.aleLido == False)  # noqa: E712
    return query.order_by(Alerta.aleDataHora.desc()).all()


@router.put("/{alerta_id}/lido", response_model=AlertaOut, dependencies=[Depends(_coordenacao)])
def marcar_lido(alerta_id: int, db: Session = Depends(get_db)):
    alerta = db.get(Alerta, alerta_id)
    if alerta is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alerta não encontrado.")
    alerta.aleLido = True
    db.commit()
    db.refresh(alerta)
    return alerta
