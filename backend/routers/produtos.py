"""CRUD de Produtos + busca por EAN (preparando o scanner da Fase 3)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.produto import Produto
from schemas.produto import ProdutoCreate, ProdutoOut, ProdutoUpdate

router = APIRouter(prefix="/produtos", tags=["Produtos"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("", response_model=list[ProdutoOut], dependencies=[Depends(get_current_user)])
def listar(db: Session = Depends(get_db)):
    return db.query(Produto).all()


@router.get("/por-ean/{ean}", response_model=ProdutoOut, dependencies=[Depends(get_current_user)])
def obter_por_ean(ean: str, db: Session = Depends(get_db)):
    """Busca por código de barras — usado pelo scanner do enfermeiro."""
    produto = db.query(Produto).filter(Produto.proEan == ean).first()
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nenhum produto com este EAN.")
    return produto


@router.get("/{produto_id}", response_model=ProdutoOut, dependencies=[Depends(get_current_user)])
def obter(produto_id: int, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    return produto


@router.post("", response_model=ProdutoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: ProdutoCreate, db: Session = Depends(get_db)):
    if dados.proEan and db.query(Produto).filter(Produto.proEan == dados.proEan).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe produto com este EAN.")
    payload = dados.model_dump()
    payload["proTipo"] = dados.proTipo.value
    produto = Produto(**payload)
    db.add(produto)
    db.commit()
    db.refresh(produto)
    return produto


@router.put("/{produto_id}", response_model=ProdutoOut, dependencies=[Depends(_pode_editar)])
def atualizar(produto_id: int, dados: ProdutoUpdate, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    alteracoes = dados.model_dump(exclude_unset=True)
    if "proTipo" in alteracoes and alteracoes["proTipo"] is not None:
        alteracoes["proTipo"] = dados.proTipo.value
    for campo, valor in alteracoes.items():
        setattr(produto, campo, valor)
    db.commit()
    db.refresh(produto)
    return produto


@router.delete("/{produto_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desativar(produto_id: int, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    produto.proAtivo = False
    db.commit()
