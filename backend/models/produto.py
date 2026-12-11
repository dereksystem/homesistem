"""Modelos do domínio Produto: Unidade, Fabricante, Grupo, Subgrupo, Forma
Farmacêutica, Princípio Ativo e Produto (com seus vínculos)."""

from sqlalchemy import (
    Boolean,
    Column,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from core.database import Base


class Unidade(Base):
    __tablename__ = "Unidade"

    uniId = Column(Integer, primary_key=True, autoincrement=True)
    uniSigla = Column(String(10), nullable=False, unique=True)
    uniDescricao = Column(String(50), nullable=False)
    uniAtivo = Column(Boolean, nullable=False, default=True)


class Fabricante(Base):
    __tablename__ = "Fabricante"

    fabId = Column(Integer, primary_key=True, autoincrement=True)
    fabNome = Column(String(150), nullable=False)
    fabAtivo = Column(Boolean, nullable=False, default=True)


class FormaFarmaceutica(Base):
    """Como o medicamento se apresenta (comprimido, xarope, pomada, injetável...)."""

    __tablename__ = "FormaFarmaceutica"

    ffaId = Column(Integer, primary_key=True, autoincrement=True)
    ffaNome = Column(String(100), nullable=False)
    ffaAtivo = Column(Boolean, nullable=False, default=True)


class PrincipioAtivo(Base):
    """Catálogo de princípios ativos (substância química), reutilizável (M:N com Produto)."""

    __tablename__ = "PrincipioAtivo"

    priId = Column(Integer, primary_key=True, autoincrement=True)
    priNome = Column(String(150), nullable=False)
    priAtivo = Column(Boolean, nullable=False, default=True)


class Grupo(Base):
    __tablename__ = "Grupo"

    gruId = Column(Integer, primary_key=True, autoincrement=True)
    gruNome = Column(String(100), nullable=False)


class Subgrupo(Base):
    __tablename__ = "Subgrupo"

    sgrId = Column(Integer, primary_key=True, autoincrement=True)
    sgrGrupoId = Column(Integer, ForeignKey("Grupo.gruId"), nullable=False)
    sgrNome = Column(String(100), nullable=False)


class ProdutoPrincipio(Base):
    """Vínculo M:N Produto <-> Princípio Ativo."""

    __tablename__ = "ProdutoPrincipio"
    __table_args__ = (UniqueConstraint("prpProdutoId", "prpPrincipioId", name="UQ_ProdutoPrincipio"),)

    prpId = Column(Integer, primary_key=True, autoincrement=True)
    prpProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    prpPrincipioId = Column(Integer, ForeignKey("PrincipioAtivo.priId"), nullable=False)


class Produto(Base):
    __tablename__ = "Produto"

    proId = Column(Integer, primary_key=True, autoincrement=True)
    proNome = Column(String(200), nullable=False)  # nome comercial
    proEan = Column(String(14), nullable=True)  # código de barras (scanner)
    proUnidadeId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=False)  # unidade base
    proFabricanteId = Column(Integer, ForeignKey("Fabricante.fabId"), nullable=True)
    proSubgrupoId = Column(Integer, ForeignKey("Subgrupo.sgrId"), nullable=True)
    proGrupoId = Column(Integer, ForeignKey("Grupo.gruId"), nullable=True)
    proTipo = Column(String(12), nullable=False)  # MEDICAMENTO | MATERIAL
    proAtivo = Column(Boolean, nullable=False, default=True)
    # Atributos clínicos / logísticos
    proFormaId = Column(Integer, ForeignKey("FormaFarmaceutica.ffaId"), nullable=True)
    proConcentracao = Column(String(60), nullable=True)  # ex.: "500 mg", "10 mg/mL"
    proUnidadeDosagemId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=True)  # unidade da dosagem
    proUnidadeEntradaId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=True)  # como compra (cx)
    proUnidadeSaidaId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=True)    # como dispensa (cp)
    proFatorEntrada = Column(Numeric(18, 3), nullable=True)  # qtd de saída por 1 unidade de entrada
    proArmazenamento = Column(String(200), nullable=True)
    proRefrigerado = Column(Boolean, nullable=False, default=False)  # exige geladeira (2–8°C)

    principios = relationship(
        "PrincipioAtivo", secondary="ProdutoPrincipio", lazy="selectin"
    )
