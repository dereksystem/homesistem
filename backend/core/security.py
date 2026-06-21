"""Hash de senha (bcrypt) e geração/validação de tokens JWT."""

from datetime import datetime, timedelta, timezone

import bcrypt
from jose import JWTError, jwt

from .config import settings

# bcrypt opera sobre no máximo 72 bytes; truncamos para evitar ValueError
# em senhas longas (comportamento padrão e seguro do algoritmo).
_BCRYPT_MAX_BYTES = 72


def _para_bytes(senha: str) -> bytes:
    return senha.encode("utf-8")[:_BCRYPT_MAX_BYTES]


def hash_senha(senha: str) -> str:
    """Gera o hash bcrypt de uma senha em texto puro."""
    return bcrypt.hashpw(_para_bytes(senha), bcrypt.gensalt()).decode("utf-8")


def verificar_senha(senha: str, senha_hash: str) -> bool:
    """Confere se a senha em texto puro corresponde ao hash armazenado."""
    try:
        return bcrypt.checkpw(_para_bytes(senha), senha_hash.encode("utf-8"))
    except ValueError:
        # Hash malformado/inválido no banco — trata como não-conferido.
        return False


def criar_access_token(usuario_id: int, perfil: str, minutos: int | None = None) -> str:
    """Cria um JWT com o id do usuário (sub) e o perfil RBAC."""
    expira = datetime.now(timezone.utc) + timedelta(minutes=minutos or settings.jwt_expire_minutes)
    payload = {"sub": str(usuario_id), "perfil": perfil, "exp": expira}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decodificar_token(token: str) -> dict:
    """Decodifica e valida o JWT. Lança JWTError se inválido/expirado."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


__all__ = ["hash_senha", "verificar_senha", "criar_access_token", "decodificar_token", "JWTError"]
