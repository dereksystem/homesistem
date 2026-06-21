"""CRUDs de apoio do produto: Unidades, Fabricantes, Grupos e Subgrupos.

São cadastros simples (listar/criar) que alimentam o cadastro de Produto.
Edição restrita a Administrador e Farmacêutico; leitura a qualquer autenticado.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.produto import Fabricante, Grupo, Subgrupo, Unidade
from schemas.produto import (
    FabricanteCreate,
    FabricanteOut,
    GrupoCreate,
    GrupoOut,
    SubgrupoCreate,
    SubgrupoOut,
    UnidadeCreate,
    UnidadeOut,
)

router = APIRouter(prefix="/apoio", tags=["Apoio (Produto)"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)
_autenticado = get_current_user


# ---- Unidades ----
@router.get("/unidades", response_model=list[UnidadeOut], dependencies=[Depends(_autenticado)])
def listar_unidades(db: Session = Depends(get_db)):
    return db.query(Unidade).all()


@router.post("/unidades", response_model=UnidadeOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_unidade(dados: UnidadeCreate, db: Session = Depends(get_db)):
    item = Unidade(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


# ---- Fabricantes ----
@router.get("/fabricantes", response_model=list[FabricanteOut], dependencies=[Depends(_autenticado)])
def listar_fabricantes(db: Session = Depends(get_db)):
    return db.query(Fabricante).all()


@router.post("/fabricantes", response_model=FabricanteOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_fabricante(dados: FabricanteCreate, db: Session = Depends(get_db)):
    item = Fabricante(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


# ---- Grupos ----
@router.get("/grupos", response_model=list[GrupoOut], dependencies=[Depends(_autenticado)])
def listar_grupos(db: Session = Depends(get_db)):
    return db.query(Grupo).all()


@router.post("/grupos", response_model=GrupoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_grupo(dados: GrupoCreate, db: Session = Depends(get_db)):
    item = Grupo(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


# ---- Subgrupos ----
@router.get("/subgrupos", response_model=list[SubgrupoOut], dependencies=[Depends(_autenticado)])
def listar_subgrupos(db: Session = Depends(get_db)):
    return db.query(Subgrupo).all()


@router.post("/subgrupos", response_model=SubgrupoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_subgrupo(dados: SubgrupoCreate, db: Session = Depends(get_db)):
    item = Subgrupo(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item
