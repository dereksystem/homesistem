"""Schemas de Pedido de Compra."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class PedidoCompraItemIn(BaseModel):
    produto_id: int
    quantidade: float = Field(gt=0)
    valor: float | None = None


class PedidoCompraCreate(BaseModel):
    fornecedor_id: int
    itens: list[PedidoCompraItemIn] = Field(min_length=1)


class PedidoCompraItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    pciId: int
    pciProdutoId: int
    pciQuantidade: float
    pciValor: float | None = None


class PedidoCompraOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    pcoId: int
    pcoFornecedorId: int
    pcoData: date | None = None
    pcoStatus: str
    pcoUsuarioId: int
    itens: list[PedidoCompraItemOut] = []
