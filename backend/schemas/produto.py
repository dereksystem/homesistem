"""Schemas de Produto e tabelas de apoio (Unidade, Fabricante, Forma Farmacêutica,
Princípio Ativo, Grupo, Subgrupo)."""

from pydantic import BaseModel, ConfigDict

from models.enums import TipoProduto


# ---- Unidade ----
class UnidadeCreate(BaseModel):
    uniSigla: str
    uniDescricao: str
    uniAtivo: bool = True


class UnidadeUpdate(BaseModel):
    uniSigla: str | None = None
    uniDescricao: str | None = None
    uniAtivo: bool | None = None


class UnidadeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    uniId: int
    uniSigla: str
    uniDescricao: str
    uniAtivo: bool = True


# ---- Fabricante ----
class FabricanteCreate(BaseModel):
    fabNome: str
    fabAtivo: bool = True


class FabricanteUpdate(BaseModel):
    fabNome: str | None = None
    fabAtivo: bool | None = None


class FabricanteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    fabId: int
    fabNome: str
    fabAtivo: bool = True


# ---- Forma Farmacêutica ----
class FormaFarmaceuticaCreate(BaseModel):
    ffaNome: str
    ffaAtivo: bool = True


class FormaFarmaceuticaUpdate(BaseModel):
    ffaNome: str | None = None
    ffaAtivo: bool | None = None


class FormaFarmaceuticaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    ffaId: int
    ffaNome: str
    ffaAtivo: bool = True


# ---- Princípio Ativo ----
class PrincipioAtivoCreate(BaseModel):
    priNome: str
    priAtivo: bool = True


class PrincipioAtivoUpdate(BaseModel):
    priNome: str | None = None
    priAtivo: bool | None = None


class PrincipioAtivoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    priId: int
    priNome: str
    priAtivo: bool = True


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
    proGrupoId: int | None = None
    proTipo: TipoProduto
    proAtivo: bool = True
    proFormaId: int | None = None
    proConcentracao: str | None = None
    proUnidadeDosagemId: int | None = None
    proUnidadeEntradaId: int | None = None
    proUnidadeSaidaId: int | None = None
    proFatorEntrada: float | None = None
    proArmazenamento: str | None = None
    proRefrigerado: bool = False


class ProdutoCreate(ProdutoBase):
    principio_ids: list[int] = []


class ProdutoUpdate(BaseModel):
    proNome: str | None = None
    proEan: str | None = None
    proUnidadeId: int | None = None
    proFabricanteId: int | None = None
    proSubgrupoId: int | None = None
    proGrupoId: int | None = None
    proTipo: TipoProduto | None = None
    proAtivo: bool | None = None
    proFormaId: int | None = None
    proConcentracao: str | None = None
    proUnidadeDosagemId: int | None = None
    proUnidadeEntradaId: int | None = None
    proUnidadeSaidaId: int | None = None
    proFatorEntrada: float | None = None
    proArmazenamento: str | None = None
    proRefrigerado: bool | None = None
    principio_ids: list[int] | None = None


class ProdutoOut(ProdutoBase):
    model_config = ConfigDict(from_attributes=True)
    proId: int


class ProdutoDetalhe(ProdutoOut):
    principios: list[PrincipioAtivoOut] = []


# ---- Grid paginado de produtos ----
class ProdutoGridItem(BaseModel):
    proId: int
    proNome: str
    proEan: str | None = None
    proTipo: str
    proAtivo: bool
    proGrupoId: int | None = None
    proSubgrupoId: int | None = None
    proFormaId: int | None = None
    proConcentracao: str | None = None
    estoqueTotal: float = 0


class ProdutoGridOut(BaseModel):
    total: int
    pagina: int
    por_pagina: int
    itens: list[ProdutoGridItem] = []
