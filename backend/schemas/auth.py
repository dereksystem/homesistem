"""Schemas de autenticação."""

from pydantic import BaseModel

from models.enums import Perfil


class LoginRequest(BaseModel):
    email: str
    senha: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    perfil: Perfil
    # 'ambiente' indica para qual interface o front deve redirecionar após o login.
    ambiente: str  # ADMINISTRATIVO | ENFERMEIRO


class UsuarioAutenticado(BaseModel):
    usuId: int
    usuNome: str
    usuEmail: str
    perfil: Perfil
    modulos: list[str] = []  # módulos do painel liberados (Grupos de Acesso)
