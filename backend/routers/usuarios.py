"""CRUD de Usuários — restrito ao perfil Administrador."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import require_perfil
from core.database import get_db
from core.security import hash_senha
from models.enums import Perfil
from models.usuario import Usuario
from schemas.usuario import UsuarioCreate, UsuarioOut, UsuarioUpdate

router = APIRouter(
    prefix="/usuarios",
    tags=["Usuários"],
    dependencies=[Depends(require_perfil(Perfil.ADMINISTRADOR))],
)


@router.get("", response_model=list[UsuarioOut])
def listar(db: Session = Depends(get_db)):
    return db.query(Usuario).all()


@router.get("/{usuario_id}", response_model=UsuarioOut)
def obter(usuario_id: int, db: Session = Depends(get_db)):
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado.")
    return usuario


@router.post("", response_model=UsuarioOut, status_code=status.HTTP_201_CREATED)
def criar(dados: UsuarioCreate, db: Session = Depends(get_db)):
    if db.query(Usuario).filter(Usuario.usuEmail == dados.usuEmail).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe usuário com este e-mail.")
    usuario = Usuario(
        usuNome=dados.usuNome,
        usuEmail=dados.usuEmail,
        usuPerfil=dados.usuPerfil.value,
        usuGrupoId=dados.usuGrupoId,
        usuAtivo=dados.usuAtivo,
        usuSenhaHash=hash_senha(dados.senha),
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario


@router.put("/{usuario_id}", response_model=UsuarioOut)
def atualizar(usuario_id: int, dados: UsuarioUpdate, db: Session = Depends(get_db)):
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado.")

    if dados.usuNome is not None:
        usuario.usuNome = dados.usuNome
    if dados.usuEmail is not None:
        usuario.usuEmail = dados.usuEmail
    if dados.usuPerfil is not None:
        usuario.usuPerfil = dados.usuPerfil.value
    if dados.usuGrupoId is not None:
        usuario.usuGrupoId = dados.usuGrupoId
    if dados.usuAtivo is not None:
        usuario.usuAtivo = dados.usuAtivo
    if dados.senha is not None:
        usuario.usuSenhaHash = hash_senha(dados.senha)

    db.commit()
    db.refresh(usuario)
    return usuario


@router.delete("/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def desativar(usuario_id: int, db: Session = Depends(get_db)):
    """Soft-delete: marca o usuário como inativo."""
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado.")
    usuario.usuAtivo = False
    db.commit()
