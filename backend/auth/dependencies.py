"""Dependencies de autenticação e autorização (RBAC)."""

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from core.database import get_db
from core.security import JWTError, decodificar_token
from models.enums import Perfil
from models.usuario import Usuario

# tokenUrl aponta para a rota de login (usado pelo botão "Authorize" do /docs).
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

_CRED_INVALIDA = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Credenciais inválidas ou token expirado.",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Usuario:
    """Valida o JWT e retorna o usuário correspondente, ativo."""
    try:
        payload = decodificar_token(token)
        usuario_id = int(payload.get("sub"))
    except (JWTError, TypeError, ValueError):
        raise _CRED_INVALIDA

    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.usuAtivo:
        raise _CRED_INVALIDA
    return usuario


def enfermeiro_autorizado_paciente(db: Session, usuario: Usuario, paciente_id: int) -> bool:
    """Regra de acesso por paciente.

    Administrador/Farmacêutico acessam qualquer paciente. Enfermeiro só acessa
    pacientes aos quais está vinculado (tabela PacienteTecnico).
    """
    if usuario.usuPerfil != Perfil.ENFERMEIRO.value:
        return True
    from models.paciente import PacienteTecnico

    vinculo = (
        db.query(PacienteTecnico)
        .filter(
            PacienteTecnico.ptcPacienteId == paciente_id,
            PacienteTecnico.ptcUsuarioId == usuario.usuId,
        )
        .first()
    )
    return vinculo is not None


def require_perfil(*perfis: Perfil):
    """Factory de dependency que restringe a rota aos perfis informados.

    Uso: dependencies=[Depends(require_perfil(Perfil.ADMINISTRADOR))]
    """
    permitidos = {p.value for p in perfis}

    def _verificar(usuario: Usuario = Depends(get_current_user)) -> Usuario:
        if usuario.usuPerfil not in permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Seu perfil não tem permissão para esta operação.",
            )
        return usuario

    return _verificar
