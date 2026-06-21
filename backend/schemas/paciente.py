"""Schemas de Paciente e Endereço."""

from datetime import date

from pydantic import BaseModel, ConfigDict

from models.enums import TipoEndereco


# ---- Endereço ----
class EnderecoBase(BaseModel):
    endTipo: TipoEndereco
    endLogradouro: str
    endNumero: str | None = None
    endComplemento: str | None = None
    endBairro: str | None = None
    endCidade: str | None = None
    endUf: str | None = None
    endCep: str | None = None


class EnderecoCreate(EnderecoBase):
    pass


class EnderecoOut(EnderecoBase):
    model_config = ConfigDict(from_attributes=True)
    endId: int
    endPacienteId: int


# ---- Paciente ----
class PacienteBase(BaseModel):
    pacNome: str
    pacDocumento: str | None = None
    pacPeriodoInicio: date | None = None
    pacPeriodoFim: date | None = None
    pacAtivo: bool = True


class PacienteCreate(PacienteBase):
    pass


class PacienteUpdate(BaseModel):
    pacNome: str | None = None
    pacDocumento: str | None = None
    pacPeriodoInicio: date | None = None
    pacPeriodoFim: date | None = None
    pacAtivo: bool | None = None


class PacienteOut(PacienteBase):
    model_config = ConfigDict(from_attributes=True)
    pacId: int


class PacienteDetalhe(PacienteOut):
    enderecos: list[EnderecoOut] = []


# ---- Vínculo Paciente <-> Técnico (Enfermeiro/Cuidador) ----
class TecnicoVinculoIn(BaseModel):
    usuario_id: int
    periodo_inicio: date | None = None
    periodo_fim: date | None = None
    horario: str | None = None


class TecnicoVinculoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    ptcId: int
    ptcPacienteId: int
    ptcUsuarioId: int
    ptcHorario: str | None = None


# ---- Receita ----
class ReceitaItemIn(BaseModel):
    produto_id: int
    dose: str | None = None
    frequencia: str | None = None
    periodo: str | None = None
    consumo_diario: float | None = None  # base do estoque mínimo
    orientacoes: str | None = None


class ReceitaCreate(BaseModel):
    data: date | None = None
    permanente: bool = False
    periodo_inicio: date | None = None
    periodo_fim: date | None = None
    observacao: str | None = None
    itens: list[ReceitaItemIn] = []


class ReceitaItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    rciId: int
    rciProdutoId: int
    rciDose: str | None = None
    rciFrequencia: str | None = None
    rciPeriodo: str | None = None
    rciConsumoDiario: float | None = None
    rciOrientacoes: str | None = None


class ReceitaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    recId: int
    recPacienteId: int
    recData: date | None = None
    recPermanente: bool
    recPeriodoInicio: date | None = None
    recPeriodoFim: date | None = None
    recObservacao: str | None = None
    recAtivo: bool
    itens: list[ReceitaItemOut] = []
