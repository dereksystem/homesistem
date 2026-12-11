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


def _quarentena_ativa(db: Session) -> Local | None:
    """Local de quarentena ativo, se houver. Espelha `estoque_service.local_quarentena`."""
    return (
        db.query(Local)
        .filter(Local.locTipo == TipoLocal.BLOQUEIO.value, Local.locAtivo == True)  # noqa: E712
        .first()
    )


def _impedir_desativar_quarentena(local: Local):
    """A quarentena é global e única — desativá-la parava a varredura de vencidos.

    Sem ela, `estoque_service.local_quarentena` levanta erro a cada varredura, o
    agendador perde o ciclo inteiro e a geração de kits para em silêncio; e como o
    vencido nunca sai do estoque, a condição nunca se resolve sozinha.
    """
    if local.locTipo == TipoLocal.BLOQUEIO.value:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "O local de quarentena não pode ser desativado: a varredura de lotes "
            "vencidos depende dele.",
        )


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
    # A quarentena é global e única: `local_quarentena` faz `.first()` sem ordenação,
    # então um segundo BLOQUEIO ativo tornaria o destino dos vencidos arbitrário e
    # partiria em dois o relatório de descarte, que o design declara global.
    if dados.locTipo == TipoLocal.BLOQUEIO and dados.locAtivo and _quarentena_ativa(db):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Já existe um local de quarentena ativo. A quarentena é global e única.",
        )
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
    campos = dados.model_dump(exclude_unset=True)
    if campos.get("locAtivo") is False:
        _impedir_desativar_quarentena(local)
    for campo, valor in campos.items():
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
    _impedir_desativar_quarentena(local)
    local.locAtivo = False
    db.commit()
