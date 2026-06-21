"""Listagem e cadastro de Lotes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.estoque import Lote
from schemas.estoque import LoteCreate, LoteOut

router = APIRouter(prefix="/lotes", tags=["Lotes"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("", response_model=list[LoteOut], dependencies=[Depends(get_current_user)])
def listar(produto_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(Lote)
    if produto_id is not None:
        query = query.filter(Lote.lotProdutoId == produto_id)
    return query.order_by(Lote.lotValidade.asc()).all()


@router.get("/{lote_id}", response_model=LoteOut, dependencies=[Depends(get_current_user)])
def obter(lote_id: int, db: Session = Depends(get_db)):
    lote = db.get(Lote, lote_id)
    if lote is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lote não encontrado.")
    return lote


@router.post("", response_model=LoteOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: LoteCreate, db: Session = Depends(get_db)):
    existe = (
        db.query(Lote)
        .filter(Lote.lotProdutoId == dados.lotProdutoId, Lote.lotNumero == dados.lotNumero)
        .first()
    )
    if existe:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe este lote para o produto.")
    lote = Lote(**dados.model_dump())
    db.add(lote)
    db.commit()
    db.refresh(lote)
    return lote
