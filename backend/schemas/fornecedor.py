"""Schemas de Fornecedor."""

from pydantic import BaseModel, ConfigDict


class FornecedorBase(BaseModel):
    forNome: str
    forCnpj: str | None = None
    forAtivo: bool = True


class FornecedorCreate(FornecedorBase):
    pass


class FornecedorUpdate(BaseModel):
    forNome: str | None = None
    forCnpj: str | None = None
    forAtivo: bool | None = None


class FornecedorOut(FornecedorBase):
    model_config = ConfigDict(from_attributes=True)

    forId: int
