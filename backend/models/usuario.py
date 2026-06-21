"""Modelo de Usuário (acesso e RBAC)."""

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, func

from core.database import Base


class Usuario(Base):
    __tablename__ = "Usuario"

    usuId = Column(Integer, primary_key=True, autoincrement=True)
    usuNome = Column(String(150), nullable=False)
    usuEmail = Column(String(150), nullable=False, unique=True)
    usuSenhaHash = Column(String(255), nullable=False)
    usuPerfil = Column(String(20), nullable=False)
    usuGrupoId = Column(Integer, ForeignKey("GrupoAcesso.graId"), nullable=True)
    usuAtivo = Column(Boolean, nullable=False, default=True)
    usuCriadoEm = Column(DateTime, server_default=func.sysdatetime())
