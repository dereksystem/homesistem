"""Schemas de Usuário."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from models.enums import Perfil

# Observação: usamos `str` (não EmailStr) porque o sistema permite e-mails
# de domínios internos/reservados (ex.: admin@homecare.local), que o
# email-validator rejeitaria. A unicidade do e-mail é garantida no banco.


class UsuarioBase(BaseModel):
    usuNome: str
    usuEmail: str
    usuPerfil: Perfil
    usuAtivo: bool = True


class UsuarioCreate(UsuarioBase):
    senha: str


class UsuarioUpdate(BaseModel):
    usuNome: str | None = None
    usuEmail: str | None = None
    usuPerfil: Perfil | None = None
    usuAtivo: bool | None = None
    senha: str | None = None


class UsuarioOut(UsuarioBase):
    model_config = ConfigDict(from_attributes=True)

    usuId: int
    usuCriadoEm: datetime | None = None
