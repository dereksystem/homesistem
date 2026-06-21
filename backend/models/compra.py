"""Modelos de Pedido de Compra (Fornecedor -> Farmácia Central)."""

from sqlalchemy import Column, Date, ForeignKey, Integer, Numeric, String, text
from sqlalchemy.orm import relationship

from core.database import Base


class PedidoCompra(Base):
    __tablename__ = "PedidoCompra"

    pcoId = Column(Integer, primary_key=True, autoincrement=True)
    pcoFornecedorId = Column(Integer, ForeignKey("Fornecedor.forId"), nullable=False)
    pcoData = Column(Date, server_default=text("CAST(SYSDATETIME() AS DATE)"))
    pcoStatus = Column(String(12), nullable=False, default="ABERTO")  # ABERTO|RECEBIDO|CANCELADO
    pcoUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)

    itens = relationship("PedidoCompraItem", back_populates="pedido", cascade="all, delete-orphan")


class PedidoCompraItem(Base):
    __tablename__ = "PedidoCompraItem"

    pciId = Column(Integer, primary_key=True, autoincrement=True)
    pciPedidoCompraId = Column(Integer, ForeignKey("PedidoCompra.pcoId"), nullable=False)
    pciProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    pciQuantidade = Column(Numeric(18, 3), nullable=False)
    pciValor = Column(Numeric(18, 2), nullable=True)

    pedido = relationship("PedidoCompra", back_populates="itens")
    produto = relationship("Produto")
