"""Schemas do domínio Estoque: Lote, Movimentação, operações e consultas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from models.enums import TipoMovimentacao


# ---- Lote ----
class LoteBase(BaseModel):
    lotProdutoId: int
    lotNumero: str
    lotValidade: date
    lotFornecedorId: int | None = None


class LoteCreate(LoteBase):
    pass


class LoteOut(LoteBase):
    model_config = ConfigDict(from_attributes=True)
    lotId: int


# ---- Operações de movimentação ----
class EntradaIn(BaseModel):
    lote_id: int
    local_destino_id: int
    quantidade: float = Field(gt=0)
    obs: str | None = None


class AjusteIn(BaseModel):
    lote_id: int
    local_id: int
    quantidade: float = Field(description="Positivo soma, negativo subtrai")
    obs: str | None = None


class TransferenciaLoteIn(BaseModel):
    lote_id: int
    local_origem_id: int
    local_destino_id: int
    quantidade: float = Field(gt=0)
    obs: str | None = None


class TransferenciaFefoIn(BaseModel):
    """Transferência por produto: o sistema escolhe os lotes por FEFO."""
    produto_id: int
    local_origem_id: int
    local_destino_id: int
    quantidade: float = Field(gt=0)
    obs: str | None = None


class SaidaFefoIn(BaseModel):
    produto_id: int
    local_origem_id: int
    quantidade: float = Field(gt=0)
    obs: str | None = None


class MovimentacaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    movId: int
    movTipo: TipoMovimentacao
    movLoteId: int
    movOrigemLocalId: int | None
    movDestinoLocalId: int | None
    movQuantidade: float
    movUsuarioId: int
    movDataHora: datetime | None = None
    movObs: str | None = None


# ---- Consultas (saldo / alertas) ----
class SaldoItemOut(BaseModel):
    localId: int
    loteId: int
    loteNumero: str
    validade: date
    produtoId: int
    produtoNome: str
    quantidade: float


class AlertaValidadeOut(SaldoItemOut):
    diasParaVencer: int


# ---- Quarentena de lote vencido ----
class LoteVencidoOut(BaseModel):
    """Lote vencido com saldo em um local."""

    loteId: int
    loteNumero: str
    validade: date
    produtoId: int
    produtoNome: str
    quantidade: float
    diasVencido: int


class ItemQuarentenaIn(BaseModel):
    lote_id: int
    quantidade: float


class QuarentenaIn(BaseModel):
    local_origem_id: int
    itens: list[ItemQuarentenaIn]
    obs: str | None = None


class ProcedenciaOut(BaseModel):
    """De onde veio (e quanto veio) uma parcela do lote que está em quarentena."""

    localId: int
    localNome: str
    quantidade: float


class SaldoQuarentenaOut(SaldoItemOut):
    """Saldo em quarentena com procedência — é o relatório de descarte.

    A quarentena é global de propósito: `movOrigemLocalId` preserva de onde cada
    lote veio, então a procedência sai do livro-razão, sem tabela nova.
    """

    procedencia: list[ProcedenciaOut] = []
