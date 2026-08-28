"""Modelos do domínio Estoque: Lote, EstoqueSaldo, Movimentacao."""

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from core.database import Base


class Lote(Base):
    __tablename__ = "Lote"
    __table_args__ = (UniqueConstraint("lotProdutoId", "lotNumero", name="UQ_Lote_ProdutoNumero"),)

    lotId = Column(Integer, primary_key=True, autoincrement=True)
    lotProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    lotNumero = Column(String(50), nullable=False)
    lotValidade = Column(Date, nullable=False)
    lotFornecedorId = Column(Integer, ForeignKey("Fornecedor.forId"), nullable=True)
    lotCriadoEm = Column(DateTime, server_default=func.now())  # data de entrada do lote

    produto = relationship("Produto")


class EstoqueSaldo(Base):
    """Saldo materializado por (Local, Lote). Atualizado a cada movimentação."""

    __tablename__ = "EstoqueSaldo"
    __table_args__ = (UniqueConstraint("estLocalId", "estLoteId", name="UQ_EstoqueSaldo"),)

    estId = Column(Integer, primary_key=True, autoincrement=True)
    estLocalId = Column(Integer, ForeignKey("Local.locId"), nullable=False)
    estLoteId = Column(Integer, ForeignKey("Lote.lotId"), nullable=False)
    estQuantidade = Column(Numeric(18, 3), nullable=False, default=0)

    lote = relationship("Lote")


class Movimentacao(Base):
    """Livro-razão imutável de toda movimentação de estoque (auditoria/recall)."""

    __tablename__ = "Movimentacao"

    movId = Column(Integer, primary_key=True, autoincrement=True)
    movTipo = Column(String(15), nullable=False)  # ENTRADA|SAIDA|TRANSFERENCIA|BAIXA|AJUSTE
    movLoteId = Column(Integer, ForeignKey("Lote.lotId"), nullable=False)
    movOrigemLocalId = Column(Integer, ForeignKey("Local.locId"), nullable=True)
    movDestinoLocalId = Column(Integer, ForeignKey("Local.locId"), nullable=True)
    movQuantidade = Column(Numeric(18, 3), nullable=False)
    movUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)
    movDataHora = Column(DateTime, server_default=func.now())
    movObs = Column(String(500), nullable=True)
    movRequisicaoId = Column(Integer, ForeignKey("Requisicao.reqId"), nullable=True)

    lote = relationship("Lote")
