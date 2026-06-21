"""Modelos da Requisição (Central -> Casa do Paciente) e seus itens.

Máquina de estados:
  PEDIDO -> ENVIADO -> ENTREGUE -> CONFIRMADO | CONFIRMADO_COM_FALTA | RECUSADO
"""

from sqlalchemy import Column, Computed, DateTime, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import relationship

from core.database import Base


class Requisicao(Base):
    __tablename__ = "Requisicao"

    reqId = Column(Integer, primary_key=True, autoincrement=True)
    reqLocalDestinoId = Column(Integer, ForeignKey("Local.locId"), nullable=False)
    reqPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    reqStatus = Column(String(22), nullable=False, default="PEDIDO")
    reqNivelUrgencia = Column(String(12), nullable=False, default="PADRAO")
    reqUsuarioSolicitanteId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)
    reqDataSolicitacao = Column(DateTime, server_default=func.sysdatetime())
    reqDataEnvio = Column(DateTime, nullable=True)
    reqDataEntrega = Column(DateTime, nullable=True)

    itens = relationship("RequisicaoItem", back_populates="requisicao", cascade="all, delete-orphan")


class RequisicaoItem(Base):
    """Item por produto. rqiQtdeAtendida é preenchida no envio (FEFO)."""

    __tablename__ = "RequisicaoItem"

    rqiId = Column(Integer, primary_key=True, autoincrement=True)
    rqiRequisicaoId = Column(Integer, ForeignKey("Requisicao.reqId"), nullable=False)
    rqiProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    rqiQtdeSolicitada = Column(Numeric(18, 3), nullable=False)
    rqiQtdeAtendida = Column(Numeric(18, 3), nullable=False, default=0)
    # Coluna calculada/persistida no banco (solicitada - atendida): só leitura.
    rqiFalta = Column(
        Numeric(18, 3),
        Computed("rqiQtdeSolicitada - rqiQtdeAtendida", persisted=True),
    )

    requisicao = relationship("Requisicao", back_populates="itens")
    produto = relationship("Produto")
