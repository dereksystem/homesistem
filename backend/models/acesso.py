"""Modelos de Grupo de Acesso e Log de atividade (auditoria)."""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func

from core.database import Base


class GrupoAcesso(Base):
    __tablename__ = "GrupoAcesso"

    graId = Column(Integer, primary_key=True, autoincrement=True)
    graNome = Column(String(100), nullable=False)
    graModulos = Column(String(500), nullable=True)  # CSV de módulos permitidos


class LogAtividade(Base):
    """Registro de auditoria: cada ação de escrita (gravada por middleware)."""

    __tablename__ = "LogAtividade"

    logId = Column(Integer, primary_key=True, autoincrement=True)
    logUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)
    logMetodo = Column(String(10), nullable=False)
    logCaminho = Column(String(300), nullable=False)
    logStatus = Column(Integer, nullable=True)
    logDataHora = Column(DateTime, server_default=func.sysdatetime())
