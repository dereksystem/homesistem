"""Rota de autenticação (login)."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from core.database import get_db
from core.security import criar_access_token, verificar_senha
from models.enums import Perfil
from models.usuario import Usuario
from schemas.auth import Token

router = APIRouter(prefix="/auth", tags=["Autenticação"])

# Mapeia o perfil RBAC para o ambiente/interface de destino após o login.
_AMBIENTE_POR_PERFIL = {
    Perfil.ADMINISTRADOR.value: "ADMINISTRATIVO",
    Perfil.FARMACEUTICO.value: "ADMINISTRATIVO",
    Perfil.ENFERMEIRO.value: "ENFERMEIRO",
}


@router.post("/login", response_model=Token)
def login(
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> Token:
    """Autentica por e-mail/senha e devolve o token JWT + ambiente de destino.

    O campo 'username' do formulário OAuth2 recebe o e-mail do usuário.
    """
    usuario = db.query(Usuario).filter(Usuario.usuEmail == form.username).first()
    if usuario is None or not verificar_senha(form.password, usuario.usuSenhaHash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not usuario.usuAtivo:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Usuário inativo.")

    # Audita o login bem-sucedido (com o usuário identificado).
    from models.acesso import LogAtividade

    db.add(LogAtividade(logUsuarioId=usuario.usuId, logMetodo="POST",
                        logCaminho="/api/v1/auth/login", logStatus=200))
    db.commit()

    token = criar_access_token(usuario.usuId, usuario.usuPerfil)
    return Token(
        access_token=token,
        perfil=Perfil(usuario.usuPerfil),
        ambiente=_AMBIENTE_POR_PERFIL.get(usuario.usuPerfil, "ADMINISTRATIVO"),
    )
