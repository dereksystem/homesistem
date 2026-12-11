"""Schemas de Requisição, seus itens e da baixa por administração."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from models.enums import NivelUrgencia, StatusRequisicao


# ---- Criação ----
class RequisicaoItemIn(BaseModel):
    produto_id: int
    quantidade: float = Field(gt=0)


class RequisicaoCreate(BaseModel):
    paciente_id: int
    urgencia: NivelUrgencia = NivelUrgencia.PADRAO
    itens: list[RequisicaoItemIn] = Field(min_length=1)


class RecusaIn(BaseModel):
    motivo: str | None = None


# ---- Recebimento item a item ----
class RecebimentoItemIn(BaseModel):
    produto_id: int
    quantidade_recebida: float = Field(ge=0)


class RecebimentoIn(BaseModel):
    itens: list[RecebimentoItemIn] = Field(min_length=1)


# ---- Saída ----
class RequisicaoItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    rqiId: int
    rqiProdutoId: int
    rqiQtdeSolicitada: float
    rqiQtdeEnviada: float
    rqiQtdeRecebida: float
    rqiFalta: float | None = None


class RequisicaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    reqId: int
    reqPacienteId: int
    reqLocalDestinoId: int
    reqStatus: StatusRequisicao
    reqNivelUrgencia: NivelUrgencia
    reqUsuarioSolicitanteId: int
    reqDataSolicitacao: datetime | None = None
    reqDataEnvio: datetime | None = None
    reqDataEntrega: datetime | None = None
    itens: list[RequisicaoItemOut] = []


# ---- Baixa por administração ----
class AdministracaoIn(BaseModel):
    paciente_id: int
    produto_id: int
    quantidade: float = Field(gt=0)
    obs: str | None = None
