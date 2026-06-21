"""Modelo de Alerta para a Coordenação (ex.: requisição confirmada com falta)."""

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, func

from core.database import Base


class Alerta(Base):
    __tablename__ = "Alerta"

    aleId = Column(Integer, primary_key=True, autoincrement=True)
    aleTipo = Column(String(30), nullable=False)  # CONFIRMADO_COM_FALTA | VALIDADE_PROXIMA | EMERGENCIA
    aleRequisicaoId = Column(Integer, ForeignKey("Requisicao.reqId"), nullable=True)
    aleMensagem = Column(String(500), nullable=False)
    aleLido = Column(Boolean, nullable=False, default=False)
    aleDataHora = Column(DateTime, server_default=func.sysdatetime())
    aleDestinoPerfil = Column(String(20), nullable=False, default="ADMINISTRADOR")
