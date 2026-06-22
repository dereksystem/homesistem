"""Rota de autenticação (login)."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_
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
    """Autentica por **ID** (ou e-mail) + senha e devolve o token JWT + ambiente.

    O campo 'username' do formulário OAuth2 aceita o ID do usuário ou o e-mail.
    O e-mail permanece cadastrado para futura recuperação de senha.
    """
    identificador = form.username.strip()
    condicoes = [Usuario.usuEmail == identificador]
    if identificador.isdigit():
        condicoes.append(Usuario.usuId == int(identificador))
    usuario = db.query(Usuario).filter(or_(*condicoes)).first()
    if usuario is None or not verificar_senha(form.password, usuario.usuSenhaHash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="ID/e-mail ou senha incorretos.",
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
