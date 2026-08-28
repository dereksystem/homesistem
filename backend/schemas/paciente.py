"""Schemas de Paciente e Endereço."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from models.enums import NivelUrgencia, TipoEndereco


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


# ---- Endereço principal embutido no cadastro do paciente ----
class EnderecoPrincipalIn(BaseModel):
    """Campos do endereço PRINCIPAL informados junto do cadastro do paciente."""
    logradouro: str | None = None
    numero: str | None = None
    complemento: str | None = None
    bairro: str | None = None
    cidade: str | None = None
    uf: str | None = None
    cep: str | None = None


# ---- Paciente ----
class PacienteBase(BaseModel):
    pacNome: str
    pacDocumento: str | None = None  # CPF
    pacNascimento: date | None = None
    pacResponsavel: str | None = None
    pacTelefone1: str | None = None
    pacTelefone2: str | None = None
    pacPeriodoInicio: date | None = None
    pacPeriodoFim: date | None = None
    pacAtivo: bool = True


class PacienteCreate(PacienteBase):
    endereco: EnderecoPrincipalIn | None = None


class PacienteUpdate(BaseModel):
    pacNome: str | None = None
    pacDocumento: str | None = None
    pacNascimento: date | None = None
    pacResponsavel: str | None = None
    pacTelefone1: str | None = None
    pacTelefone2: str | None = None
    pacPeriodoInicio: date | None = None
    pacPeriodoFim: date | None = None
    pacAtivo: bool | None = None
    endereco: EnderecoPrincipalIn | None = None


class PacienteOut(PacienteBase):
    model_config = ConfigDict(from_attributes=True)
    pacId: int


class PacienteDetalhe(PacienteOut):
    enderecos: list[EnderecoOut] = []


# ---- Kit periódico ----
class KitItemIn(BaseModel):
    produto_id: int
    quantidade: float


class KitItemOut(BaseModel):
    kiiId: int
    produtoId: int
    produtoNome: str
    quantidade: float


class KitCreate(BaseModel):
    paciente_id: int
    nome: str
    intervalo_dias: int
    data_inicio: date | None = None   # 1ª geração; padrão = hoje
    ativo: bool = True
    itens: list[KitItemIn] = []


class KitUpdate(BaseModel):
    nome: str | None = None
    intervalo_dias: int | None = None
    proxima_data: date | None = None
    ativo: bool | None = None
    itens: list[KitItemIn] | None = None


class KitOut(BaseModel):
    kitId: int
    kitPacienteId: int
    kitNome: str
    kitIntervaloDias: int
    kitProximaData: date
    kitUltimaGeracao: date | None = None
    kitAtivo: bool
    itens: list[KitItemOut] = []


# ---- Quarentena de lote vencido (escopada ao paciente/Casa) ----
class ItemQuarentenaCasaIn(BaseModel):
    lote_id: int
    quantidade: float


class QuarentenaCasaIn(BaseModel):
    itens: list[ItemQuarentenaCasaIn]


# ---- Perda de dosagem ----
class PerdaCreate(BaseModel):
    produto_id: int
    quantidade: float
    motivo: str | None = None
    data: date | None = None


class PerdaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    perId: int
    perPacienteId: int
    perProdutoId: int
    perQuantidade: float
    perMotivo: str | None = None
    perData: date | None = None
    perUsuarioId: int | None = None


# ---- Escala do enfermeiro (turnos por dia) ----
class EscalaCreate(BaseModel):
    """Gera/atualiza a escala de um enfermeiro em vários dias (plantões do regime)."""
    usuario_id: int
    hora_entrada: str | None = None
    hora_saida: str | None = None
    tipo: str | None = None  # 12x36 | 24x48 | 24x72 | 24x24
    datas: list[date]
    # Quando True, apaga os plantões existentes do enfermeiro no intervalo gerado
    # antes de inserir (regeneração limpa, evita resíduo de regimes anteriores).
    limpar_periodo: bool = False


class EscalaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    escId: int
    escPacienteId: int
    escUsuarioId: int
    escData: date
    escHoraEntrada: str | None = None
    escHoraSaida: str | None = None
    escTipo: str | None = None
    escSubDeUsuarioId: int | None = None
    escSubMotivo: str | None = None


class EscalaUpdate(BaseModel):
    """Edita um plantão já lançado (horários / regime)."""
    hora_entrada: str | None = None
    hora_saida: str | None = None
    tipo: str | None = None


class EscalaEditarLote(BaseModel):
    """Edita todos os plantões de um enfermeiro (opcionalmente num período)."""
    usuario_id: int
    hora_entrada: str | None = None
    hora_saida: str | None = None
    tipo: str | None = None
    inicio: date | None = None
    fim: date | None = None


class EscalaSubstituir(BaseModel):
    """Substitui o enfermeiro de um plantão, registrando o motivo."""
    novo_usuario_id: int
    motivo: str | None = None


class EscalaExcluir(BaseModel):
    """Exclui um plantão informando o motivo da exclusão."""
    motivo: str | None = None


class EscalaExclusaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    exclId: int
    exclUsuarioId: int
    exclData: date
    exclHoraEntrada: str | None = None
    exclHoraSaida: str | None = None
    exclTipo: str | None = None
    exclMotivo: str | None = None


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


# ---- Receita / Prescrição ----
class ReceitaItemIn(BaseModel):
    produto_id: int
    dose: str | None = None              # dosagem do paciente
    unidade_id: int | None = None        # unidade da dosagem
    modo_administracao: str | None = None
    frequencia: str | None = None        # período de administração (12/12h...)
    periodo: str | None = None
    consumo_diario: float | None = None  # base do estoque mínimo
    orientacoes: str | None = None


class ReceitaCreate(BaseModel):
    data: date | None = None             # data de cadastro (fixada em hoje no cadastro)
    permanente: bool = False
    periodo_inicio: date | None = None   # início da administração
    periodo_fim: date | None = None      # previsão de fim (máx 30 dias)
    descricao: str | None = None         # descrição da prescrição
    observacao: str | None = None
    itens: list[ReceitaItemIn] = []


class ReceitaItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    rciId: int
    rciProdutoId: int
    rciDose: str | None = None
    rciUnidadeId: int | None = None
    rciModoAdministracao: str | None = None
    rciFrequencia: str | None = None
    rciPeriodo: str | None = None
    rciConsumoDiario: float | None = None
    rciOrientacoes: str | None = None


# ---- Solicitação (requisição) a partir de uma prescrição ----
class SolicitacaoItemIn(BaseModel):
    produto_id: int
    quantidade: float


class SolicitacaoCreate(BaseModel):
    urgencia: NivelUrgencia = NivelUrgencia.PADRAO
    itens: list[SolicitacaoItemIn] = []


class ReceitaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    recId: int
    recPacienteId: int
    recData: date | None = None
    recPermanente: bool
    recPeriodoInicio: date | None = None
    recPeriodoFim: date | None = None
    recDescricao: str | None = None
    recObservacao: str | None = None
    recAtivo: bool
    recUsuarioId: int | None = None       # quem lançou
    recCriadoEm: datetime | None = None   # inclusão (auditoria)
    itens: list[ReceitaItemOut] = []
