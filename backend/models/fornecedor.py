"""Modelo de Fornecedor."""

from sqlalchemy import Boolean, Column, Integer, String

from core.database import Base


class Fornecedor(Base):
    __tablename__ = "Fornecedor"

    forId = Column(Integer, primary_key=True, autoincrement=True)
    forNome = Column(String(150), nullable=False)
    forCnpj = Column(String(18), nullable=True)
    forAtivo = Column(Boolean, nullable=False, default=True)
