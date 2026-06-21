"""CRUD de Locais (almoxarifados) — com filtro por tipo CENTRAL/SATELITE."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil, TipoLocal
from models.local import Local
from schemas.local import LocalCreate, LocalOut, LocalUpdate

router = APIRouter(prefix="/locais", tags=["Locais"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("", response_model=list[LocalOut], dependencies=[Depends(get_current_user)])
def listar(tipo: TipoLocal | None = None, db: Session = Depends(get_db)):
    query = db.query(Local)
    if tipo is not None:
        query = query.filter(Local.locTipo == tipo.value)
    return query.all()


@router.get("/{local_id}", response_model=LocalOut, dependencies=[Depends(get_current_user)])
def obter(local_id: int, db: Session = Depends(get_db)):
    local = db.get(Local, local_id)
    if local is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Local não encontrado.")
    return local


@router.post("", response_model=LocalOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: LocalCreate, db: Session = Depends(get_db)):
    payload = dados.model_dump()
    payload["locTipo"] = dados.locTipo.value
    local = Local(**payload)
    db.add(local)
    db.commit()
    db.refresh(local)
    return local


@router.put("/{local_id}", response_model=LocalOut, dependencies=[Depends(_pode_editar)])
def atualizar(local_id: int, dados: LocalUpdate, db: Session = Depends(get_db)):
    local = db.get(Local, local_id)
    if local is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Local não encontrado.")
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(local, campo, valor)
    db.commit()
    db.refresh(local)
    return local


@router.delete("/{local_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desativar(local_id: int, db: Session = Depends(get_db)):
    local = db.get(Local, local_id)
    if local is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Local não encontrado.")
    local.locAtivo = False
    db.commit()
