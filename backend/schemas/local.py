"""Schemas de Local (almoxarifado)."""

from pydantic import BaseModel, ConfigDict, model_validator

from models.enums import TipoLocal


class LocalBase(BaseModel):
    locNome: str
    locTipo: TipoLocal
    locPacienteId: int | None = None
    locAtivo: bool = True

    @model_validator(mode="after")
    def _validar_coerencia(self):
        """SATELITE exige paciente; CENTRAL não deve ter paciente (espelha CK do banco)."""
        if self.locTipo == TipoLocal.SATELITE and self.locPacienteId is None:
            raise ValueError("Local SATELITE exige locPacienteId.")
        if self.locTipo == TipoLocal.CENTRAL and self.locPacienteId is not None:
            raise ValueError("Local CENTRAL não deve ter locPacienteId.")
        return self


class LocalCreate(LocalBase):
    pass


class LocalUpdate(BaseModel):
    locNome: str | None = None
    locAtivo: bool | None = None


class LocalOut(LocalBase):
    model_config = ConfigDict(from_attributes=True)

    locId: int
