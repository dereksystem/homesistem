"""CRUD de Fornecedores — Administrador e Farmacêutico editam; demais perfis leem."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.fornecedor import Fornecedor
from schemas.fornecedor import FornecedorCreate, FornecedorOut, FornecedorUpdate

router = APIRouter(prefix="/fornecedores", tags=["Fornecedores"])

# Edição restrita; leitura liberada a qualquer usuário autenticado.
_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("", response_model=list[FornecedorOut], dependencies=[Depends(get_current_user)])
def listar(db: Session = Depends(get_db)):
    return db.query(Fornecedor).all()


@router.get("/{fornecedor_id}", response_model=FornecedorOut, dependencies=[Depends(get_current_user)])
def obter(fornecedor_id: int, db: Session = Depends(get_db)):
    fornecedor = db.get(Fornecedor, fornecedor_id)
    if fornecedor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Fornecedor não encontrado.")
    return fornecedor


@router.post("", response_model=FornecedorOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: FornecedorCreate, db: Session = Depends(get_db)):
    fornecedor = Fornecedor(**dados.model_dump())
    db.add(fornecedor)
    db.commit()
    db.refresh(fornecedor)
    return fornecedor


@router.put("/{fornecedor_id}", response_model=FornecedorOut, dependencies=[Depends(_pode_editar)])
def atualizar(fornecedor_id: int, dados: FornecedorUpdate, db: Session = Depends(get_db)):
    fornecedor = db.get(Fornecedor, fornecedor_id)
    if fornecedor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Fornecedor não encontrado.")
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(fornecedor, campo, valor)
    db.commit()
    db.refresh(fornecedor)
    return fornecedor


@router.delete("/{fornecedor_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desativar(fornecedor_id: int, db: Session = Depends(get_db)):
    fornecedor = db.get(Fornecedor, fornecedor_id)
    if fornecedor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Fornecedor não encontrado.")
    fornecedor.forAtivo = False
    db.commit()
