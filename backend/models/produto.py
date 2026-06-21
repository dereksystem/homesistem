"""Modelos do domínio Produto: Unidade, Fabricante, Grupo, Subgrupo, Produto."""

from sqlalchemy import Boolean, Column, ForeignKey, Integer, String

from core.database import Base


class Unidade(Base):
    __tablename__ = "Unidade"

    uniId = Column(Integer, primary_key=True, autoincrement=True)
    uniSigla = Column(String(10), nullable=False, unique=True)
    uniDescricao = Column(String(50), nullable=False)


class Fabricante(Base):
    __tablename__ = "Fabricante"

    fabId = Column(Integer, primary_key=True, autoincrement=True)
    fabNome = Column(String(150), nullable=False)


class Grupo(Base):
    __tablename__ = "Grupo"

    gruId = Column(Integer, primary_key=True, autoincrement=True)
    gruNome = Column(String(100), nullable=False)


class Subgrupo(Base):
    __tablename__ = "Subgrupo"

    sgrId = Column(Integer, primary_key=True, autoincrement=True)
    sgrGrupoId = Column(Integer, ForeignKey("Grupo.gruId"), nullable=False)
    sgrNome = Column(String(100), nullable=False)


class Produto(Base):
    __tablename__ = "Produto"

    proId = Column(Integer, primary_key=True, autoincrement=True)
    proNome = Column(String(200), nullable=False)
    proEan = Column(String(14), nullable=True)  # código de barras (scanner)
    proUnidadeId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=False)
    proFabricanteId = Column(Integer, ForeignKey("Fabricante.fabId"), nullable=True)
    proSubgrupoId = Column(Integer, ForeignKey("Subgrupo.sgrId"), nullable=True)
    proTipo = Column(String(12), nullable=False)  # MEDICAMENTO | MATERIAL
    proAtivo = Column(Boolean, nullable=False, default=True)
