"""CRUD de Pacientes + sub-recurso de Endereços."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.paciente import Endereco, Paciente, PacienteTecnico
from models.usuario import Usuario
from schemas.paciente import (
    EnderecoCreate,
    EnderecoOut,
    PacienteCreate,
    PacienteDetalhe,
    PacienteOut,
    PacienteUpdate,
    TecnicoVinculoIn,
    TecnicoVinculoOut,
)

router = APIRouter(prefix="/pacientes", tags=["Pacientes"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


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
