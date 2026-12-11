"""CRUD de Grupos de Acesso (Administrador)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import require_perfil
from core.database import get_db
from models.acesso import GrupoAcesso
from models.enums import Perfil
from schemas.acesso import MODULOS, GrupoAcessoCreate, GrupoAcessoOut

router = APIRouter(
    prefix="/grupos-acesso",
    tags=["Grupos de Acesso"],
    dependencies=[Depends(require_perfil(Perfil.ADMINISTRADOR))],
)


def _serializar(g: GrupoAcesso) -> dict:
    return {"graId": g.graId, "graNome": g.graNome,
            "modulos": [m for m in (g.graModulos or "").split(",") if m]}


@router.get("/modulos")
def modulos_disponiveis():
    return MODULOS


@router.get("", response_model=list[GrupoAcessoOut])
def listar(db: Session = Depends(get_db)):
    return [_serializar(g) for g in db.query(GrupoAcesso).order_by(GrupoAcesso.graNome).all()]


@router.post("", response_model=GrupoAcessoOut, status_code=status.HTTP_201_CREATED)
def criar(dados: GrupoAcessoCreate, db: Session = Depends(get_db)):
    grupo = GrupoAcesso(graNome=dados.graNome, graModulos=",".join(dados.modulos))
    db.add(grupo)
    db.commit()
    db.refresh(grupo)
    return _serializar(grupo)


@router.put("/{grupo_id}", response_model=GrupoAcessoOut)
def atualizar(grupo_id: int, dados: GrupoAcessoCreate, db: Session = Depends(get_db)):
    grupo = db.get(GrupoAcesso, grupo_id)
    if grupo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grupo não encontrado.")
    grupo.graNome = dados.graNome
    grupo.graModulos = ",".join(dados.modulos)
    db.commit()
    db.refresh(grupo)
    return _serializar(grupo)


@router.delete("/{grupo_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover(grupo_id: int, db: Session = Depends(get_db)):
    grupo = db.get(GrupoAcesso, grupo_id)
    if grupo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grupo não encontrado.")
    db.delete(grupo)
    db.commit()
