"""CRUDs de apoio do produto: Unidades, Fabricantes, Formas Farmacêuticas,
Princípios Ativos, Grupos e Subgrupos.

Cadastros simples (listar/criar/editar) que alimentam o cadastro de Produto.
Edição restrita a Administrador e Farmacêutico; leitura a qualquer autenticado.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.produto import (
    Fabricante,
    FormaFarmaceutica,
    Grupo,
    PrincipioAtivo,
    Subgrupo,
    Unidade,
)
from schemas.produto import (
    FabricanteCreate,
    FabricanteOut,
    FabricanteUpdate,
    FormaFarmaceuticaCreate,
    FormaFarmaceuticaOut,
    FormaFarmaceuticaUpdate,
    GrupoCreate,
    GrupoOut,
    PrincipioAtivoCreate,
    PrincipioAtivoOut,
    PrincipioAtivoUpdate,
    SubgrupoCreate,
    SubgrupoOut,
    UnidadeCreate,
    UnidadeOut,
    UnidadeUpdate,
)

router = APIRouter(prefix="/apoio", tags=["Apoio (Produto)"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)
_autenticado = get_current_user


def _aplicar(obj, dados) -> None:
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(obj, campo, valor)


# ---- Unidades ----
@router.get("/unidades", response_model=list[UnidadeOut], dependencies=[Depends(_autenticado)])
def listar_unidades(db: Session = Depends(get_db)):
    return db.query(Unidade).order_by(Unidade.uniSigla).all()


@router.post("/unidades", response_model=UnidadeOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_unidade(dados: UnidadeCreate, db: Session = Depends(get_db)):
    if db.query(Unidade).filter(Unidade.uniSigla == dados.uniSigla).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma unidade com esta sigla.")
    item = Unidade(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/unidades/{uni_id}", response_model=UnidadeOut, dependencies=[Depends(_pode_editar)])
def atualizar_unidade(uni_id: int, dados: UnidadeUpdate, db: Session = Depends(get_db)):
    item = db.get(Unidade, uni_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unidade não encontrada.")
    if dados.uniSigla and dados.uniSigla != item.uniSigla:
        if db.query(Unidade).filter(Unidade.uniSigla == dados.uniSigla, Unidade.uniId != uni_id).first():
            raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma unidade com esta sigla.")
    _aplicar(item, dados)
    db.commit()
    db.refresh(item)
    return item


# ---- Fabricantes ----
@router.get("/fabricantes", response_model=list[FabricanteOut], dependencies=[Depends(_autenticado)])
def listar_fabricantes(db: Session = Depends(get_db)):
    return db.query(Fabricante).order_by(Fabricante.fabNome).all()


@router.post("/fabricantes", response_model=FabricanteOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_fabricante(dados: FabricanteCreate, db: Session = Depends(get_db)):
    item = Fabricante(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/fabricantes/{fab_id}", response_model=FabricanteOut, dependencies=[Depends(_pode_editar)])
def atualizar_fabricante(fab_id: int, dados: FabricanteUpdate, db: Session = Depends(get_db)):
    item = db.get(Fabricante, fab_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Fabricante não encontrado.")
    _aplicar(item, dados)
    db.commit()
    db.refresh(item)
    return item


# ---- Formas Farmacêuticas ----
@router.get("/formas-farmaceuticas", response_model=list[FormaFarmaceuticaOut],
            dependencies=[Depends(_autenticado)])
def listar_formas(db: Session = Depends(get_db)):
    return db.query(FormaFarmaceutica).order_by(FormaFarmaceutica.ffaNome).all()


@router.post("/formas-farmaceuticas", response_model=FormaFarmaceuticaOut,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_editar)])
def criar_forma(dados: FormaFarmaceuticaCreate, db: Session = Depends(get_db)):
    item = FormaFarmaceutica(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/formas-farmaceuticas/{ffa_id}", response_model=FormaFarmaceuticaOut,
            dependencies=[Depends(_pode_editar)])
def atualizar_forma(ffa_id: int, dados: FormaFarmaceuticaUpdate, db: Session = Depends(get_db)):
    item = db.get(FormaFarmaceutica, ffa_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Forma farmacêutica não encontrada.")
    _aplicar(item, dados)
    db.commit()
    db.refresh(item)
    return item


# ---- Princípios Ativos ----
@router.get("/principios-ativos", response_model=list[PrincipioAtivoOut],
            dependencies=[Depends(_autenticado)])
def listar_principios(db: Session = Depends(get_db)):
    return db.query(PrincipioAtivo).order_by(PrincipioAtivo.priNome).all()


@router.post("/principios-ativos", response_model=PrincipioAtivoOut,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_editar)])
def criar_principio(dados: PrincipioAtivoCreate, db: Session = Depends(get_db)):
    item = PrincipioAtivo(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/principios-ativos/{pri_id}", response_model=PrincipioAtivoOut,
            dependencies=[Depends(_pode_editar)])
def atualizar_principio(pri_id: int, dados: PrincipioAtivoUpdate, db: Session = Depends(get_db)):
    item = db.get(PrincipioAtivo, pri_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Princípio ativo não encontrado.")
    _aplicar(item, dados)
    db.commit()
    db.refresh(item)
    return item


# ---- Grupos ----
@router.get("/grupos", response_model=list[GrupoOut], dependencies=[Depends(_autenticado)])
def listar_grupos(db: Session = Depends(get_db)):
    return db.query(Grupo).order_by(Grupo.gruNome).all()


@router.post("/grupos", response_model=GrupoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_grupo(dados: GrupoCreate, db: Session = Depends(get_db)):
    item = Grupo(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/grupos/{gru_id}", response_model=GrupoOut, dependencies=[Depends(_pode_editar)])
def atualizar_grupo(gru_id: int, dados: GrupoCreate, db: Session = Depends(get_db)):
    item = db.get(Grupo, gru_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grupo não encontrado.")
    item.gruNome = dados.gruNome
    db.commit()
    db.refresh(item)
    return item


# ---- Subgrupos ----
@router.get("/subgrupos", response_model=list[SubgrupoOut], dependencies=[Depends(_autenticado)])
def listar_subgrupos(grupo_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(Subgrupo)
    if grupo_id is not None:
        query = query.filter(Subgrupo.sgrGrupoId == grupo_id)
    return query.order_by(Subgrupo.sgrNome).all()


@router.post("/subgrupos", response_model=SubgrupoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar_subgrupo(dados: SubgrupoCreate, db: Session = Depends(get_db)):
    item = Subgrupo(**dados.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/subgrupos/{sgr_id}", response_model=SubgrupoOut, dependencies=[Depends(_pode_editar)])
def atualizar_subgrupo(sgr_id: int, dados: SubgrupoCreate, db: Session = Depends(get_db)):
    item = db.get(Subgrupo, sgr_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subgrupo não encontrado.")
    item.sgrGrupoId = dados.sgrGrupoId
    item.sgrNome = dados.sgrNome
    db.commit()
    db.refresh(item)
    return item
