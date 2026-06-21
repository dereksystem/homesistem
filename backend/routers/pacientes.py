"""CRUD de Pacientes + sub-recursos (endereços, técnicos, receitas, estoque)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import (
    enfermeiro_autorizado_paciente,
    get_current_user,
    require_perfil,
)
from core.database import get_db
from models.enums import Perfil
from models.paciente import Endereco, Paciente, PacienteTecnico, Receita, ReceitaItem
from models.usuario import Usuario
from schemas.paciente import (
    EnderecoCreate,
    EnderecoOut,
    PacienteCreate,
    PacienteDetalhe,
    PacienteOut,
    PacienteUpdate,
    ReceitaCreate,
    ReceitaOut,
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


@router.post("", response_model=PacienteOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: PacienteCreate, db: Session = Depends(get_db)):
    paciente = Paciente(**dados.model_dump())
    db.add(paciente)
    db.commit()
    db.refresh(paciente)
    return paciente


@router.put("/{paciente_id}", response_model=PacienteOut, dependencies=[Depends(_pode_editar)])
def atualizar(paciente_id: int, dados: PacienteUpdate, db: Session = Depends(get_db)):
    paciente = db.get(Paciente, paciente_id)
    if paciente is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(paciente, campo, valor)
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


# ---- Sub-recurso: Receitas do paciente ----
@router.get("/{paciente_id}/receitas", response_model=list[ReceitaOut])
def listar_receitas(paciente_id: int, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(get_current_user)):
    _exigir_acesso(db, usuario, paciente_id)
    return (
        db.query(Receita)
        .filter(Receita.recPacienteId == paciente_id, Receita.recAtivo == True)  # noqa: E712
        .order_by(Receita.recId.desc())
        .all()
    )


@router.post("/{paciente_id}/receitas", response_model=ReceitaOut,
             status_code=status.HTTP_201_CREATED)
def criar_receita(paciente_id: int, dados: ReceitaCreate, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(get_current_user)):
    """Cadastra uma receita (e seus itens, com consumo diário para o estoque mínimo)."""
    _exigir_acesso(db, usuario, paciente_id)
    # Constraint do banco: receita permanente não tem período; com período exige início.
    data = dados.data or date.today()
    inicio = dados.periodo_inicio
    if not dados.permanente and inicio is None:
        inicio = data
    receita = Receita(
        recPacienteId=paciente_id,
        recData=data,
        recPermanente=dados.permanente,
        recPeriodoInicio=None if dados.permanente else inicio,
        recPeriodoFim=None if dados.permanente else dados.periodo_fim,
        recObservacao=dados.observacao,
    )
    db.add(receita)
    db.flush()
    for item in dados.itens:
        db.add(
            ReceitaItem(
                rciReceitaId=receita.recId,
                rciProdutoId=item.produto_id,
                rciDose=item.dose,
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


# ---- Resumo da Home do enfermeiro ----
@router.get("/{paciente_id}/resumo")
def resumo(paciente_id: int, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_current_user)):
    """Resumo para a Home: dados do paciente, pedidos em aberto e alertas de estoque baixo."""
    paciente = _exigir_acesso(db, usuario, paciente_id)
    abertos = [
        r for r in requisicao_service.listar(db, paciente_id=paciente_id)
        if r.reqStatus in ("PEDIDO", "ENVIADO", "ENTREGUE")
    ]
    try:
        baixo = [i for i in estoque_service.estoque_minimo_paciente(db, paciente_id) if i["abaixo"]]
    except EstoqueError:
        baixo = []
    return {
        "paciente": {"pacId": paciente.pacId, "pacNome": paciente.pacNome,
                     "pacDocumento": paciente.pacDocumento},
        "pedidosAbertos": [
            {"reqId": r.reqId, "status": r.reqStatus, "urgencia": r.reqNivelUrgencia,
             "itens": len(r.itens)} for r in abertos
        ],
        "estoqueBaixo": baixo,
    }
