"""Modelo de Local (almoxarifado): Farmácia Central ou Casa de Paciente (Satélite)."""

from sqlalchemy import Boolean, Column, ForeignKey, Integer, String

from core.database import Base


class Local(Base):
    __tablename__ = "Local"

    locId = Column(Integer, primary_key=True, autoincrement=True)
    locNome = Column(String(150), nullable=False)
    locTipo = Column(String(10), nullable=False)  # CENTRAL | SATELITE
    locPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=True)
    locAtivo = Column(Boolean, nullable=False, default=True)
