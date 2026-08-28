"""CRUD de Pacientes + sub-recursos (endereços, técnicos, receitas, estoque)."""

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import (
    enfermeiro_autorizado_paciente,
    get_current_user,
    require_perfil,
)
from core.database import get_db
from models.alerta import Alerta
from models.enums import NivelUrgencia, Perfil
from models.paciente import (
    Endereco,
    Escala,
    EscalaExclusao,
    Paciente,
    PacienteTecnico,
    Perda,
    Receita,
    ReceitaItem,
)
from models.produto import Produto
from models.usuario import Usuario
from services.requisicao_service import RequisicaoError
from services.ws_manager import gerenciador
from schemas.paciente import (
    EnderecoCreate,
    EnderecoOut,
    EnderecoPrincipalIn,
    EscalaCreate,
    EscalaEditarLote,
    EscalaExcluir,
    EscalaExclusaoOut,
    EscalaOut,
    EscalaSubstituir,
    EscalaUpdate,
    PacienteCreate,
    PacienteDetalhe,
    PacienteOut,
    PacienteUpdate,
    PerdaCreate,
    PerdaOut,
    QuarentenaCasaIn,
    ReceitaCreate,
    ReceitaOut,
    SolicitacaoCreate,
    TecnicoVinculoIn,
    TecnicoVinculoOut,
)
from services import estoque_service, requisicao_service
from services.estoque_service import EstoqueError

router = APIRouter(prefix="/pacientes", tags=["Pacientes"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


def _exigir_acesso(db: Session, usuario: Usuario, paciente_id: int) -> Paciente:
    """Garante que o paciente existe e que o usuário pode acessá-lo (RBAC por vínculo)."""
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    if not enfermeiro_autorizado_paciente(db, usuario, paciente_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não está vinculado a este paciente.")
    return paciente


@router.get("", response_model=list[PacienteOut])
def listar(db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    """Lista pacientes. Enfermeiro vê apenas os pacientes a que está vinculado."""
    query = db.query(Paciente)
    if usuario.usuPerfil == Perfil.ENFERMEIRO.value:
        query = query.join(
            PacienteTecnico, PacienteTecnico.ptcPacienteId == Paciente.pacId
        ).filter(PacienteTecnico.ptcUsuarioId == usuario.usuId)
    return query.all()


@router.get("/{paciente_id}", response_model=PacienteDetalhe, dependencies=[Depends(get_current_user)])
def obter(paciente_id: int, db: Session = Depends(get_db)):
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    return paciente


def _upsert_endereco_principal(db: Session, paciente_id: int, dados: EnderecoPrincipalIn | None) -> None:
    """Cria/atualiza o endereço PRINCIPAL do paciente a partir do cadastro.

    Sem logradouro não há o que gravar (endLogradouro é obrigatório no banco).
    """
    if dados is None or not (dados.logradouro and dados.logradouro.strip()):
        return
    endereco = (
        db.query(Endereco)
        .filter(Endereco.endPacienteId == paciente_id, Endereco.endTipo == "PRINCIPAL")
        .first()
    )
    if endereco is None:
        endereco = Endereco(endPacienteId=paciente_id, endTipo="PRINCIPAL",
                            endLogradouro=dados.logradouro)
        db.add(endereco)
    endereco.endLogradouro = dados.logradouro
    endereco.endNumero = dados.numero
    endereco.endComplemento = dados.complemento
    endereco.endBairro = dados.bairro
    endereco.endCidade = dados.cidade
    endereco.endUf = dados.uf
    endereco.endCep = dados.cep


@router.post("", response_model=PacienteOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: PacienteCreate, db: Session = Depends(get_db)):
    paciente = Paciente(**dados.model_dump(exclude={"endereco"}))
    db.add(paciente)
    db.flush()  # garante pacId p/ vincular o endereço
    _upsert_endereco_principal(db, paciente.pacId, dados.endereco)
    estoque_service.garantir_casa_do_paciente(db, paciente.pacId)  # cria a Casa (satélite) automaticamente
    db.commit()
    db.refresh(paciente)
    return paciente


@router.put("/{paciente_id}", response_model=PacienteOut, dependencies=[Depends(_pode_editar)])
def atualizar(paciente_id: int, dados: PacienteUpdate, db: Session = Depends(get_db)):
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    for campo, valor in dados.model_dump(exclude_unset=True, exclude={"endereco"}).items():
        setattr(paciente, campo, valor)
    if dados.endereco is not None:
        _upsert_endereco_principal(db, paciente_id, dados.endereco)
    db.commit()
    db.refresh(paciente)
    return paciente


@router.delete("/{paciente_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desativar(paciente_id: int, db: Session = Depends(get_db)):
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    paciente.pacAtivo = False
    db.commit()


# ---- Sub-recurso: Endereços do paciente ----
@router.get("/{paciente_id}/enderecos", response_model=list[EnderecoOut],
            dependencies=[Depends(get_current_user)])
def listar_enderecos(paciente_id: int, db: Session = Depends(get_db)):
    if db.get(Paciente, paciente_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    return db.query(Endereco).filter(Endereco.endPacienteId == paciente_id).all()


@router.post("/{paciente_id}/enderecos", response_model=EnderecoOut,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_editar)])
def criar_endereco(paciente_id: int, dados: EnderecoCreate, db: Session = Depends(get_db)):
    if db.get(Paciente, paciente_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    payload = dados.model_dump()
    payload["endTipo"] = dados.endTipo.value
    endereco = Endereco(endPacienteId=paciente_id, **payload)
    db.add(endereco)
    db.commit()
    db.refresh(endereco)
    return endereco


# ---- Sub-recurso: Técnicos (enfermeiros) vinculados ao paciente ----
@router.get("/{paciente_id}/tecnicos", response_model=list[TecnicoVinculoOut],
            dependencies=[Depends(get_current_user)])
def listar_tecnicos(paciente_id: int, db: Session = Depends(get_db)):
    return db.query(PacienteTecnico).filter(PacienteTecnico.ptcPacienteId == paciente_id).all()


@router.post("/{paciente_id}/tecnicos", response_model=TecnicoVinculoOut,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_editar)])
def vincular_tecnico(paciente_id: int, dados: TecnicoVinculoIn, db: Session = Depends(get_db)):
    """Vincula um Enfermeiro/Cuidador ao paciente (define o acesso do enfermeiro)."""
    if db.get(Paciente, paciente_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    usuario = db.get(Usuario, dados.usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado.")
    if usuario.usuPerfil != Perfil.ENFERMEIRO.value:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "O usuário precisa ter perfil ENFERMEIRO.")
    if db.query(PacienteTecnico).filter(
        PacienteTecnico.ptcPacienteId == paciente_id,
        PacienteTecnico.ptcUsuarioId == dados.usuario_id,
    ).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Técnico já vinculado a este paciente.")

    vinculo = PacienteTecnico(
        ptcPacienteId=paciente_id,
        ptcUsuarioId=dados.usuario_id,
        ptcPeriodoInicio=dados.periodo_inicio,
        ptcPeriodoFim=dados.periodo_fim,
        ptcHorario=dados.horario,
    )
    db.add(vinculo)
    db.commit()
    db.refresh(vinculo)
    return vinculo


@router.delete("/{paciente_id}/tecnicos/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desvincular_tecnico(paciente_id: int, usuario_id: int, db: Session = Depends(get_db)):
    vinculo = db.query(PacienteTecnico).filter(
        PacienteTecnico.ptcPacienteId == paciente_id,
        PacienteTecnico.ptcUsuarioId == usuario_id,
    ).first()
    if vinculo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vínculo não encontrado.")
    db.delete(vinculo)
    db.commit()


# ---- Sub-recurso: Escala do enfermeiro ----
@router.get("/{paciente_id}/escalas", response_model=list[EscalaOut],
            dependencies=[Depends(get_current_user)])
def listar_escalas(paciente_id: int, usuario_id: int | None = None,
                   inicio: date | None = None, fim: date | None = None,
                   db: Session = Depends(get_db)):
    """Lista os turnos da escala (filtra por enfermeiro e período, p/ o calendário)."""
    query = db.query(Escala).filter(Escala.escPacienteId == paciente_id)
    if usuario_id is not None:
        query = query.filter(Escala.escUsuarioId == usuario_id)
    if inicio is not None:
        query = query.filter(Escala.escData >= inicio)
    if fim is not None:
        query = query.filter(Escala.escData <= fim)
    return query.order_by(Escala.escData).all()


@router.post("/{paciente_id}/escalas", response_model=list[EscalaOut],
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_editar)])
def gerar_escala(paciente_id: int, dados: EscalaCreate, db: Session = Depends(get_db)):
    """Gera a escala do enfermeiro (plantões do regime) — upsert por dia.

    Se `limpar_periodo`, apaga antes os plantões do enfermeiro entre a menor e a
    maior data informadas (regeneração limpa).
    """
    if db.get(Paciente, paciente_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    if not db.query(PacienteTecnico).filter(
        PacienteTecnico.ptcPacienteId == paciente_id,
        PacienteTecnico.ptcUsuarioId == dados.usuario_id,
    ).first():
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Enfermeiro não está vinculado a este paciente.")
    if not dados.datas:
        return []

    if dados.limpar_periodo:
        db.query(Escala).filter(
            Escala.escPacienteId == paciente_id,
            Escala.escUsuarioId == dados.usuario_id,
            Escala.escData >= min(dados.datas),
            Escala.escData <= max(dados.datas),
        ).delete(synchronize_session=False)

    resultado = []
    for dia in dados.datas:
        escala = db.query(Escala).filter(
            Escala.escPacienteId == paciente_id,
            Escala.escUsuarioId == dados.usuario_id,
            Escala.escData == dia,
        ).first()
        if escala is None:
            escala = Escala(escPacienteId=paciente_id, escUsuarioId=dados.usuario_id, escData=dia)
            db.add(escala)
        escala.escHoraEntrada = dados.hora_entrada
        escala.escHoraSaida = dados.hora_saida
        escala.escTipo = dados.tipo
        resultado.append(escala)
    db.commit()
    for e in resultado:
        db.refresh(e)
    return resultado


# Rota estática antes da dinâmica /{esc_id} (senão o conversor int barra "exclusoes").
@router.get("/{paciente_id}/escalas/exclusoes", response_model=list[EscalaExclusaoOut],
            dependencies=[Depends(get_current_user)])
def listar_exclusoes_escala(paciente_id: int, inicio: date | None = None,
                            fim: date | None = None, db: Session = Depends(get_db)):
    """Plantões excluídos da escala (com o motivo), p/ exibir no detalhe do dia."""
    query = db.query(EscalaExclusao).filter(EscalaExclusao.exclPacienteId == paciente_id)
    if inicio is not None:
        query = query.filter(EscalaExclusao.exclData >= inicio)
    if fim is not None:
        query = query.filter(EscalaExclusao.exclData <= fim)
    return query.order_by(EscalaExclusao.exclId.desc()).all()


@router.post("/{paciente_id}/escalas/editar-lote", dependencies=[Depends(_pode_editar)])
def editar_escala_lote(paciente_id: int, dados: EscalaEditarLote,
                       db: Session = Depends(get_db)):
    """Edita TODOS os plantões de um enfermeiro (horário/regime), opcionalmente num período."""
    valores = {}
    if dados.hora_entrada is not None:
        valores[Escala.escHoraEntrada] = dados.hora_entrada
    if dados.hora_saida is not None:
        valores[Escala.escHoraSaida] = dados.hora_saida
    if dados.tipo is not None:
        valores[Escala.escTipo] = dados.tipo
    if not valores:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Informe ao menos um campo (entrada, saída ou regime) para alterar.")
    query = db.query(Escala).filter(
        Escala.escPacienteId == paciente_id,
        Escala.escUsuarioId == dados.usuario_id,
    )
    if dados.inicio is not None:
        query = query.filter(Escala.escData >= dados.inicio)
    if dados.fim is not None:
        query = query.filter(Escala.escData <= dados.fim)
    n = query.update(valores, synchronize_session=False)
    db.commit()
    return {"atualizados": n}


@router.patch("/{paciente_id}/escalas/{esc_id}", response_model=EscalaOut,
              dependencies=[Depends(_pode_editar)])
def editar_escala(paciente_id: int, esc_id: int, dados: EscalaUpdate,
                  db: Session = Depends(get_db)):
    """Edita um plantão já lançado (horário de entrada/saída e regime)."""
    escala = db.query(Escala).filter(
        Escala.escId == esc_id, Escala.escPacienteId == paciente_id
    ).first()
    if escala is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plantão não encontrado.")
    if dados.hora_entrada is not None:
        escala.escHoraEntrada = dados.hora_entrada
    if dados.hora_saida is not None:
        escala.escHoraSaida = dados.hora_saida
    if dados.tipo is not None:
        escala.escTipo = dados.tipo
    db.commit()
    db.refresh(escala)
    return escala


@router.delete("/{paciente_id}/escalas/{esc_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def remover_escala(paciente_id: int, esc_id: int, db: Session = Depends(get_db)):
    escala = db.query(Escala).filter(
        Escala.escId == esc_id, Escala.escPacienteId == paciente_id
    ).first()
    if escala is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Escala não encontrada.")
    db.delete(escala)
    db.commit()


@router.post("/{paciente_id}/escalas/{esc_id}/excluir", status_code=status.HTTP_204_NO_CONTENT,
             dependencies=[Depends(_pode_editar)])
def excluir_escala_com_motivo(paciente_id: int, esc_id: int, dados: EscalaExcluir,
                              db: Session = Depends(get_db),
                              usuario: Usuario = Depends(get_current_user)):
    """Exclui um plantão registrando o motivo da exclusão (auditoria)."""
    escala = db.query(Escala).filter(
        Escala.escId == esc_id, Escala.escPacienteId == paciente_id
    ).first()
    if escala is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plantão não encontrado.")
    db.add(EscalaExclusao(
        exclPacienteId=paciente_id,
        exclUsuarioId=escala.escUsuarioId,
        exclData=escala.escData,
        exclHoraEntrada=escala.escHoraEntrada,
        exclHoraSaida=escala.escHoraSaida,
        exclTipo=escala.escTipo,
        exclMotivo=dados.motivo,
        exclPorUsuarioId=usuario.usuId,
    ))
    db.delete(escala)
    db.commit()


@router.post("/{paciente_id}/escalas/{esc_id}/substituir", response_model=EscalaOut,
             dependencies=[Depends(_pode_editar)])
def substituir_escala(paciente_id: int, esc_id: int, dados: EscalaSubstituir,
                      db: Session = Depends(get_db),
                      usuario: Usuario = Depends(get_current_user)):
    """Troca o enfermeiro de um plantão por outro vinculado, registrando o motivo."""
    escala = db.query(Escala).filter(
        Escala.escId == esc_id, Escala.escPacienteId == paciente_id
    ).first()
    if escala is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plantão não encontrado.")
    if dados.novo_usuario_id == escala.escUsuarioId:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Escolha um enfermeiro diferente.")
    if not db.query(PacienteTecnico).filter(
        PacienteTecnico.ptcPacienteId == paciente_id,
        PacienteTecnico.ptcUsuarioId == dados.novo_usuario_id,
    ).first():
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "O enfermeiro substituto não está vinculado a este paciente.")
    # O substituto não pode já ter um plantão no mesmo dia (UNIQUE pac,usu,data).
    if db.query(Escala).filter(
        Escala.escPacienteId == paciente_id,
        Escala.escUsuarioId == dados.novo_usuario_id,
        Escala.escData == escala.escData,
        Escala.escId != esc_id,
    ).first():
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "O enfermeiro substituto já tem plantão neste dia.")

    escala.escSubDeUsuarioId = escala.escUsuarioId
    escala.escUsuarioId = dados.novo_usuario_id
    escala.escSubMotivo = dados.motivo
    escala.escSubUsuarioId = usuario.usuId
    escala.escSubEm = datetime.now()
    db.commit()
    db.refresh(escala)
    return escala


# ---- Sub-recurso: Receitas do paciente ----
@router.get("/{paciente_id}/receitas", response_model=list[ReceitaOut])
def listar_receitas(paciente_id: int, arquivadas: bool = False,
                    db: Session = Depends(get_db),
                    usuario: Usuario = Depends(get_current_user)):
    """Lista prescrições do paciente (ativas por padrão; arquivadas=true p/ as arquivadas)."""
    _exigir_acesso(db, usuario, paciente_id)
    return (
        db.query(Receita)
        .filter(Receita.recPacienteId == paciente_id, Receita.recAtivo == (not arquivadas))
        .order_by(Receita.recId.desc())
        .all()
    )


def _receita_do_paciente(db: Session, paciente_id: int, rec_id: int) -> Receita:
    rec = db.query(Receita).filter(
        Receita.recId == rec_id, Receita.recPacienteId == paciente_id
    ).first()
    if rec is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prescrição não encontrada.")
    return rec


@router.post("/{paciente_id}/receitas/{rec_id}/arquivar", response_model=ReceitaOut,
             dependencies=[Depends(_pode_editar)])
def arquivar_receita(paciente_id: int, rec_id: int, db: Session = Depends(get_db)):
    """Arquiva uma prescrição (recAtivo = 0)."""
    rec = _receita_do_paciente(db, paciente_id, rec_id)
    rec.recAtivo = False
    db.commit()
    db.refresh(rec)
    return rec


@router.post("/{paciente_id}/receitas/{rec_id}/desarquivar", response_model=ReceitaOut,
             dependencies=[Depends(_pode_editar)])
def desarquivar_receita(paciente_id: int, rec_id: int, db: Session = Depends(get_db)):
    """Reativa uma prescrição arquivada (recAtivo = 1)."""
    rec = _receita_do_paciente(db, paciente_id, rec_id)
    rec.recAtivo = True
    db.commit()
    db.refresh(rec)
    return rec


@router.post("/{paciente_id}/receitas/{rec_id}/solicitar",
             dependencies=[Depends(_pode_editar)])
def solicitar_da_receita(paciente_id: int, rec_id: int, dados: SolicitacaoCreate,
                         db: Session = Depends(get_db),
                         usuario: Usuario = Depends(get_current_user)):
    """Cria uma solicitação (Requisição) p/ separar e entregar os itens na Casa do paciente."""
    receita = _receita_do_paciente(db, paciente_id, rec_id)
    itens = [i for i in dados.itens if i.quantidade and i.quantidade > 0]
    if not itens:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Informe ao menos um item com quantidade.")
    # Prescrição com período: o envio precisa durar até o fim dela.
    # Permanente não tem horizonte definido, então não há cobertura a exigir.
    cobertura = None
    if not receita.recPermanente and receita.recPeriodoFim:
        dias = (receita.recPeriodoFim - date.today()).days
        cobertura = dias if dias > 0 else None
    try:
        req = requisicao_service.criar_requisicao(
            db,
            paciente_id=paciente_id,
            itens=[{"produto_id": i.produto_id, "quantidade": i.quantidade} for i in itens],
            usuario_id=usuario.usuId,
            urgencia=dados.urgencia,
            cobertura_dias=cobertura,
        )
        db.commit()
        db.refresh(req)
    except (EstoqueError, RequisicaoError) as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    # Emergência: empurra o alerta em tempo real para a Coordenação (igual ao fluxo do enfermeiro).
    if req.reqNivelUrgencia == NivelUrgencia.EMERGENCIA.value:
        alerta = (
            db.query(Alerta).filter(Alerta.aleRequisicaoId == req.reqId)
            .order_by(Alerta.aleId.desc()).first()
        )
        if alerta:
            gerenciador.broadcast({
                "aleId": alerta.aleId, "aleTipo": alerta.aleTipo,
                "aleRequisicaoId": alerta.aleRequisicaoId, "aleMensagem": alerta.aleMensagem,
                "aleLido": alerta.aleLido, "aleDestinoPerfil": alerta.aleDestinoPerfil,
            })
    return {"reqId": req.reqId, "status": req.reqStatus, "itens": len(req.itens)}


@router.post("/{paciente_id}/receitas", response_model=ReceitaOut,
             status_code=status.HTTP_201_CREATED)
def criar_receita(paciente_id: int, dados: ReceitaCreate, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(get_current_user)):
    """Cadastra uma prescrição (medicação, dose, modo, período e janela de administração)."""
    _exigir_acesso(db, usuario, paciente_id)
    # Constraint do banco: receita permanente não tem período; com período exige início.
    data = dados.data or date.today()
    inicio = dados.periodo_inicio
    if not dados.permanente and inicio is None:
        inicio = data
    fim = None if dados.permanente else dados.periodo_fim
    # Regra de negócio: janela de administração de no máximo 30 dias.
    if inicio is not None and fim is not None:
        if fim < inicio:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                "A previsão de fim não pode ser anterior ao início.")
        if (fim - inicio).days > 30:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                "A janela de administração não pode exceder 30 dias.")
    receita = Receita(
        recPacienteId=paciente_id,
        recData=data,
        recPermanente=dados.permanente,
        recPeriodoInicio=None if dados.permanente else inicio,
        recPeriodoFim=fim,
        recDescricao=dados.descricao,
        recObservacao=dados.observacao,
        recUsuarioId=usuario.usuId,
    )
    db.add(receita)
    db.flush()
    for item in dados.itens:
        db.add(
            ReceitaItem(
                rciReceitaId=receita.recId,
                rciProdutoId=item.produto_id,
                rciDose=item.dose,
                rciUnidadeId=item.unidade_id,
                rciModoAdministracao=item.modo_administracao,
                rciFrequencia=item.frequencia,
                rciPeriodo=item.periodo,
                rciConsumoDiario=item.consumo_diario,
                rciOrientacoes=item.orientacoes,
            )
        )
    db.commit()
    db.refresh(receita)
    return receita


# ---- Estoque mínimo / baixa (baseado na receita) ----
@router.get("/{paciente_id}/estoque-baixo")
def estoque_baixo(paciente_id: int, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(get_current_user)):
    """Itens receitados com estoque na Casa abaixo do mínimo sugerido pela receita."""
    _exigir_acesso(db, usuario, paciente_id)
    try:
        return estoque_service.estoque_minimo_paciente(db, paciente_id)
    except EstoqueError:
        return []


# ---- Estoque atual na Casa do paciente ----
@router.get("/{paciente_id}/estoque")
def estoque_do_paciente(paciente_id: int, db: Session = Depends(get_db),
                        usuario: Usuario = Depends(get_current_user)):
    """Estoque dos medicamentos na Casa do paciente (saldo, lotes/validade, mínimo)."""
    _exigir_acesso(db, usuario, paciente_id)
    try:
        return estoque_service.estoque_paciente(db, paciente_id)
    except EstoqueError:
        return {"casaId": None, "casaNome": None, "itens": []}


# ---- Histórico de administrações (baixas) ----
@router.get("/{paciente_id}/administracoes")
def administracoes(paciente_id: int, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(get_current_user)):
    """Histórico de medicamentos administrados ao paciente (baixas no estoque da Casa)."""
    _exigir_acesso(db, usuario, paciente_id)
    try:
        return estoque_service.administracoes_paciente(db, paciente_id)
    except EstoqueError:
        return []


# ---- Sub-recurso: Perdas de dosagem ----
@router.get("/{paciente_id}/perdas", dependencies=[Depends(get_current_user)])
def listar_perdas(paciente_id: int, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(get_current_user)):
    """Lista as perdas de dosagem do paciente (medicamento, dosagem, motivo, quem lançou)."""
    _exigir_acesso(db, usuario, paciente_id)
    linhas = (
        db.query(Perda, Produto, Usuario)
        .join(Produto, Produto.proId == Perda.perProdutoId)
        .outerjoin(Usuario, Usuario.usuId == Perda.perUsuarioId)
        .filter(Perda.perPacienteId == paciente_id)
        .order_by(Perda.perId.desc())
        .all()
    )
    return [
        {
            "perId": perda.perId,
            "produtoId": perda.perProdutoId,
            "produtoNome": produto.proNome,
            "quantidade": float(perda.perQuantidade),
            "motivo": perda.perMotivo,
            "data": str(perda.perData) if perda.perData else None,
            "usuario": usu.usuNome if usu else None,
        }
        for perda, produto, usu in linhas
    ]


@router.post("/{paciente_id}/perdas", response_model=PerdaOut,
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(get_current_user)])
def criar_perda(paciente_id: int, dados: PerdaCreate, db: Session = Depends(get_db),
                usuario: Usuario = Depends(get_current_user)):
    """Registra uma perda de dosagem (dá baixa FEFO no estoque da Casa, tipo PERDA)."""
    _exigir_acesso(db, usuario, paciente_id)
    if dados.quantidade <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Quantidade deve ser maior que zero.")
    try:
        estoque_service.baixa_perda(
            db, paciente_id=paciente_id, produto_id=dados.produto_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId,
            obs=f"Perda: {dados.motivo}" if dados.motivo else None,
        )
        perda = Perda(
            perPacienteId=paciente_id,
            perProdutoId=dados.produto_id,
            perQuantidade=dados.quantidade,
            perMotivo=dados.motivo,
            perData=dados.data or date.today(),
            perUsuarioId=usuario.usuId,
        )
        db.add(perda)
        db.commit()
        db.refresh(perda)
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    return perda


# ---- Quarentena de lote vencido (escopada à Casa do paciente) ----
@router.get("/{paciente_id}/vencidos", dependencies=[Depends(get_current_user)])
def vencidos_da_casa(paciente_id: int, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    """Lotes vencidos que ainda constam no estoque da Casa do paciente."""
    _exigir_acesso(db, usuario, paciente_id)
    try:
        casa = estoque_service.local_satelite_do_paciente(db, paciente_id)
    except EstoqueError:
        return {"casaId": None, "itens": []}
    hoje = date.today()
    return {
        "casaId": casa.locId,
        "itens": [
            {
                "loteId": lote.lotId, "loteNumero": lote.lotNumero,
                "validade": str(lote.lotValidade), "produtoId": prod.proId,
                "produtoNome": prod.proNome, "quantidade": float(s.estQuantidade),
                "diasVencido": (hoje - lote.lotValidade).days,
            }
            for s, lote, prod in estoque_service.lotes_vencidos_no_local(db, casa.locId)
        ],
    }


@router.post("/{paciente_id}/vencidos/retirar", dependencies=[Depends(get_current_user)])
def retirar_vencidos(paciente_id: int, dados: QuarentenaCasaIn, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    """Enfermeiro confirma a retirada física: move os vencidos da Casa para a quarentena."""
    _exigir_acesso(db, usuario, paciente_id)
    try:
        casa = estoque_service.local_satelite_do_paciente(db, paciente_id)
        for item in dados.itens:
            estoque_service.enviar_para_quarentena(
                db, local_origem_id=casa.locId, lote_id=item.lote_id,
                quantidade=item.quantidade, usuario_id=usuario.usuId,
                obs="Retirado pelo enfermeiro na casa do paciente",
            )
        db.commit()
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    return {"retirados": len(dados.itens)}


# ---- Resumo da Home do enfermeiro ----
@router.get("/{paciente_id}/resumo")
def resumo(paciente_id: int, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_current_user)):
    """Resumo para a Home: paciente, pedidos em aberto, estoque baixo e vencidos na casa.

    `vencidos` existe porque o alerta VENCIDO_NA_CASA nasce com destino
    FARMACEUTICO e `GET /alertas` é restrito à Coordenação — ou seja, o enfermeiro,
    que é quem precisa separar o medicamento, nunca o recebe. Sem este contador a
    tela "Retirar vencidos" só apareceria para quem fosse procurá-la por conta
    própria, e o vencido ficaria indefinidamente na casa do paciente.
    """
    paciente = _exigir_acesso(db, usuario, paciente_id)
    abertos = [
        r for r in requisicao_service.listar(db, paciente_id=paciente_id)
        if r.reqStatus in ("PEDIDO", "ENVIADO", "ENTREGUE")
    ]
    try:
        baixo = [i for i in estoque_service.estoque_minimo_paciente(db, paciente_id) if i["abaixo"]]
    except EstoqueError:
        baixo = []
    try:
        casa = estoque_service.local_satelite_do_paciente(db, paciente_id)
        vencidos = len(estoque_service.lotes_vencidos_no_local(db, casa.locId))
    except EstoqueError:
        vencidos = 0
    return {
        "paciente": {"pacId": paciente.pacId, "pacNome": paciente.pacNome,
                     "pacDocumento": paciente.pacDocumento},
        "pedidosAbertos": [
            {"reqId": r.reqId, "status": r.reqStatus, "urgencia": r.reqNivelUrgencia,
             "itens": len(r.itens)} for r in abertos
        ],
        "estoqueBaixo": baixo,
        "vencidos": vencidos,
    }
