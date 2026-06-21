"""Schemas de Produto e tabelas de apoio (Unidade, Fabricante, Grupo, Subgrupo)."""

from pydantic import BaseModel, ConfigDict

from models.enums import TipoProduto


# ---- Unidade ----
class UnidadeCreate(BaseModel):
    uniSigla: str
    uniDescricao: str


class UnidadeOut(UnidadeCreate):
    model_config = ConfigDict(from_attributes=True)
    uniId: int


# ---- Fabricante ----
class FabricanteCreate(BaseModel):
    fabNome: str


class FabricanteOut(FabricanteCreate):
    model_config = ConfigDict(from_attributes=True)
    fabId: int


# ---- Grupo ----
class GrupoCreate(BaseModel):
    gruNome: str


class GrupoOut(GrupoCreate):
    model_config = ConfigDict(from_attributes=True)
    gruId: int


# ---- Subgrupo ----
class SubgrupoCreate(BaseModel):
    sgrGrupoId: int
    sgrNome: str


class SubgrupoOut(SubgrupoCreate):
    model_config = ConfigDict(from_attributes=True)
    sgrId: int


# ---- Produto ----
class ProdutoBase(BaseModel):
    proNome: str
    proEan: str | None = None
    proUnidadeId: int
    proFabricanteId: int | None = None
    proSubgrupoId: int | None = None
    proTipo: TipoProduto
    proAtivo: bool = True


class ProdutoCreate(ProdutoBase):
    pass


class ProdutoUpdate(BaseModel):
    proNome: str | None = None
    proEan: str | None = None
    proUnidadeId: int | None = None
    proFabricanteId: int | None = None
    proSubgrupoId: int | None = None
    proTipo: TipoProduto | None = None
    proAtivo: bool | None = None


class ProdutoOut(ProdutoBase):
    model_config = ConfigDict(from_attributes=True)
    proId: int
