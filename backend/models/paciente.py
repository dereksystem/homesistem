"""Modelos do domínio Paciente: Paciente, Endereco, PacienteTecnico, Receita, ReceitaItem."""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import relationship

from core.database import Base


class Paciente(Base):
    __tablename__ = "Paciente"

    pacId = Column(Integer, primary_key=True, autoincrement=True)
    pacNome = Column(String(150), nullable=False)
    pacDocumento = Column(String(20), nullable=True)
    pacPeriodoInicio = Column(Date, nullable=True)
    pacPeriodoFim = Column(Date, nullable=True)
    pacAtivo = Column(Boolean, nullable=False, default=True)

    enderecos = relationship("Endereco", back_populates="paciente", cascade="all, delete-orphan")
    receitas = relationship("Receita", back_populates="paciente", cascade="all, delete-orphan")
    tecnicos = relationship("PacienteTecnico", back_populates="paciente", cascade="all, delete-orphan")


class Endereco(Base):
    __tablename__ = "Endereco"

    endId = Column(Integer, primary_key=True, autoincrement=True)
    endPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    endTipo = Column(String(10), nullable=False)  # PRINCIPAL | ENTREGA
    endLogradouro = Column(String(200), nullable=False)
    endNumero = Column(String(20), nullable=True)
    endComplemento = Column(String(100), nullable=True)
    endBairro = Column(String(100), nullable=True)
    endCidade = Column(String(100), nullable=True)
    endUf = Column(String(2), nullable=True)
    endCep = Column(String(9), nullable=True)

    paciente = relationship("Paciente", back_populates="enderecos")


class PacienteTecnico(Base):
    """Vínculo M:N Paciente <-> Usuário (Enfermeiro/Cuidador = 'Técnico').

    O período representa o turno/horário em que o profissional fica na casa.
    """

    __tablename__ = "PacienteTecnico"
    __table_args__ = (UniqueConstraint("ptcPacienteId", "ptcUsuarioId", name="UQ_PacienteTecnico"),)

    ptcId = Column(Integer, primary_key=True, autoincrement=True)
    ptcPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    ptcUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)
    ptcPeriodoInicio = Column(Date, nullable=True)
    ptcPeriodoFim = Column(Date, nullable=True)
    ptcHorario = Column(String(100), nullable=True)

    paciente = relationship("Paciente", back_populates="tecnicos")


class Receita(Base):
    """Prescrição do paciente: por período (início/fim) OU permanente."""

    __tablename__ = "Receita"

    recId = Column(Integer, primary_key=True, autoincrement=True)
    recPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    recData = Column(Date, server_default=text("CAST(SYSDATETIME() AS DATE)"))
    recPermanente = Column(Boolean, nullable=False, default=False)
    recPeriodoInicio = Column(Date, nullable=True)
    recPeriodoFim = Column(Date, nullable=True)
    recObservacao = Column(String(500), nullable=True)
    recAtivo = Column(Boolean, nullable=False, default=True)

    paciente = relationship("Paciente", back_populates="receitas")
    itens = relationship("ReceitaItem", back_populates="receita", cascade="all, delete-orphan")


class ReceitaItem(Base):
    __tablename__ = "ReceitaItem"

    rciId = Column(Integer, primary_key=True, autoincrement=True)
    rciReceitaId = Column(Integer, ForeignKey("Receita.recId"), nullable=False)
    rciProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    rciDose = Column(String(100), nullable=True)
    rciFrequencia = Column(String(100), nullable=True)
    rciPeriodo = Column(String(100), nullable=True)
    rciConsumoDiario = Column(Numeric(18, 3), nullable=True)  # qtd/dia p/ estoque mínimo
    rciOrientacoes = Column(String(300), nullable=True)

    receita = relationship("Receita", back_populates="itens")
