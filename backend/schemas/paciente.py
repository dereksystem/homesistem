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
