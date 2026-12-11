"""Modelos do domínio Paciente: Paciente, Endereco, PacienteTecnico, Receita, ReceitaItem."""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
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
    pacDocumento = Column(String(20), nullable=True)  # CPF
    pacNascimento = Column(Date, nullable=True)
    pacResponsavel = Column(String(150), nullable=True)
    pacTelefone1 = Column(String(20), nullable=True)
    pacTelefone2 = Column(String(20), nullable=True)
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


class Escala(Base):
    """Escala de trabalho do enfermeiro na casa do paciente: um turno por dia.

    Cada linha = um dia trabalhado, com hora de entrada/saída. Os padrões
    (dia/semana/quinzena/mês) são usados pelo front para gerar vários dias.
    """

    __tablename__ = "Escala"
    __table_args__ = (
        UniqueConstraint("escPacienteId", "escUsuarioId", "escData", name="UQ_Escala"),
    )

    escId = Column(Integer, primary_key=True, autoincrement=True)
    escPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    escUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)
    escData = Column(Date, nullable=False)
    escHoraEntrada = Column(String(5), nullable=True)  # "07:00"
    escHoraSaida = Column(String(5), nullable=True)
    escTipo = Column(String(10), nullable=True)        # regime: 12x36 | 24x48 | 24x72 | 24x24
    escCriadoEm = Column(DateTime, server_default=text("now()"))
    # Substituição do enfermeiro neste plantão (quem saiu, motivo, quem fez, quando).
    escSubDeUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)
    escSubMotivo = Column(String(300), nullable=True)
    escSubUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)
    escSubEm = Column(DateTime, nullable=True)


class EscalaExclusao(Base):
    """Auditoria de plantões removidos da escala (guarda o motivo da exclusão)."""

    __tablename__ = "EscalaExclusao"

    exclId = Column(Integer, primary_key=True, autoincrement=True)
    exclPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    exclUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=False)  # enfermeiro do plantão
    exclData = Column(Date, nullable=False)
    exclHoraEntrada = Column(String(5), nullable=True)
    exclHoraSaida = Column(String(5), nullable=True)
    exclTipo = Column(String(10), nullable=True)
    exclMotivo = Column(String(300), nullable=True)
    exclPorUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)  # quem excluiu
    exclEm = Column(DateTime, server_default=text("now()"))


class Perda(Base):
    """Perda de dosagem de um medicamento na casa do paciente (lançada pelo enfermeiro).

    Gera também uma baixa FEFO no estoque da Casa (movTipo PERDA).
    """

    __tablename__ = "Perda"

    perId = Column(Integer, primary_key=True, autoincrement=True)
    perPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    perProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    perQuantidade = Column(Numeric(18, 3), nullable=False)
    perMotivo = Column(String(300), nullable=True)
    perData = Column(Date, server_default=text("CURRENT_DATE"))
    perUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)  # quem lançou
    perCriadoEm = Column(DateTime, server_default=text("now()"))


class Kit(Base):
    """Kit periódico do paciente: conjunto de itens enviado em intervalos regulares.

    Gera automaticamente uma Requisição (PEDIDO) a cada `kitIntervaloDias`, na data
    `kitProximaData`. O processamento dos vencidos é feito pelo kit_service.
    """

    __tablename__ = "Kit"

    kitId = Column(Integer, primary_key=True, autoincrement=True)
    kitPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    kitNome = Column(String(150), nullable=False)
    kitIntervaloDias = Column(Integer, nullable=False)          # período em dias (7, 14, 30...)
    kitProximaData = Column(Date, nullable=False)               # próxima geração agendada
    kitUltimaGeracao = Column(Date, nullable=True)              # última vez que gerou requisição
    kitAtivo = Column(Boolean, nullable=False, default=True)
    kitUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)  # quem cadastrou
    kitCriadoEm = Column(DateTime, server_default=text("now()"))

    itens = relationship("KitItem", back_populates="kit", cascade="all, delete-orphan")


class KitItem(Base):
    __tablename__ = "KitItem"

    kiiId = Column(Integer, primary_key=True, autoincrement=True)
    kiiKitId = Column(Integer, ForeignKey("Kit.kitId"), nullable=False)
    kiiProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    kiiQuantidade = Column(Numeric(18, 3), nullable=False)

    kit = relationship("Kit", back_populates="itens")


class Receita(Base):
    """Prescrição do paciente: por período (início/fim) OU permanente."""

    __tablename__ = "Receita"

    recId = Column(Integer, primary_key=True, autoincrement=True)
    recPacienteId = Column(Integer, ForeignKey("Paciente.pacId"), nullable=False)
    recData = Column(Date, server_default=text("CURRENT_DATE"))  # data de cadastro (editável)
    recPermanente = Column(Boolean, nullable=False, default=False)
    recPeriodoInicio = Column(Date, nullable=True)  # início da administração
    recPeriodoFim = Column(Date, nullable=True)     # previsão de fim (máx 30 dias)
    recDescricao = Column(String(500), nullable=True)  # descrição da prescrição
    recObservacao = Column(String(500), nullable=True)
    recAtivo = Column(Boolean, nullable=False, default=True)
    recUsuarioId = Column(Integer, ForeignKey("Usuario.usuId"), nullable=True)  # quem lançou
    recCriadoEm = Column(DateTime, server_default=text("now()"))        # inclusão (oculto)

    paciente = relationship("Paciente", back_populates="receitas")
    itens = relationship("ReceitaItem", back_populates="receita", cascade="all, delete-orphan")


class ReceitaItem(Base):
    __tablename__ = "ReceitaItem"

    rciId = Column(Integer, primary_key=True, autoincrement=True)
    rciReceitaId = Column(Integer, ForeignKey("Receita.recId"), nullable=False)
    rciProdutoId = Column(Integer, ForeignKey("Produto.proId"), nullable=False)
    rciDose = Column(String(100), nullable=True)  # dosagem do paciente
    rciUnidadeId = Column(Integer, ForeignKey("Unidade.uniId"), nullable=True)  # unidade da dosagem
    rciModoAdministracao = Column(String(100), nullable=True)
    rciFrequencia = Column(String(100), nullable=True)  # período de administração (12/12h...)
    rciPeriodo = Column(String(100), nullable=True)
    rciConsumoDiario = Column(Numeric(18, 3), nullable=True)  # qtd/dia p/ estoque mínimo
    rciOrientacoes = Column(String(300), nullable=True)

    receita = relationship("Receita", back_populates="itens")
