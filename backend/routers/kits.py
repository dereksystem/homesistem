"""Kits periódicos do paciente: CRUD + geração (manual e processamento agendado)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.paciente import Kit, KitItem
from models.produto import Produto
from models.usuario import Usuario
from schemas.paciente import KitCreate, KitOut, KitUpdate
from services import kit_service, requisicao_service
from services.estoque_service import EstoqueError

router = APIRouter(prefix="/kits", tags=["Kits"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


def _serial(db: Session, kit: Kit) -> KitOut:
    """Monta o KitOut com o nome dos produtos dos itens."""
    ids = [i.kiiProdutoId for i in kit.itens]
    nomes = {}
    if ids:
        nomes = {
            p.proId: p.proNome
            for p in db.query(Produto).filter(Produto.proId.in_(ids)).all()
        }
    return KitOut(
        kitId=kit.kitId, kitPacienteId=kit.kitPacienteId, kitNome=kit.kitNome,
        kitIntervaloDias=kit.kitIntervaloDias, kitProximaData=kit.kitProximaData,
        kitUltimaGeracao=kit.kitUltimaGeracao, kitAtivo=kit.kitAtivo,
        itens=[
            {
                "kiiId": i.kiiId, "produtoId": i.kiiProdutoId,
                "produtoNome": nomes.get(i.kiiProdutoId, f"Produto {i.kiiProdutoId}"),
                "quantidade": float(i.kiiQuantidade),
            }
            for i in kit.itens
        ],
    )


def _sync_itens(db: Session, kit_id: int, itens) -> None:
    """Substitui os itens do kit pela lista informada."""
    for antigo in db.query(KitItem).filter(KitItem.kiiKitId == kit_id).all():
        db.delete(antigo)
    for it in itens:
        if it.quantidade <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Quantidade do item deve ser maior que zero.")
        db.add(KitItem(kiiKitId=kit_id, kiiProdutoId=it.produto_id, kiiQuantidade=it.quantidade))


@router.get("", response_model=list[KitOut], dependencies=[Depends(get_current_user)])
def listar(paciente_id: int | None = None, db: Session = Depends(get_db)):
    """Lista os kits (opcionalmente filtrando por paciente)."""
    q = db.query(Kit)
    if paciente_id is not None:
        q = q.filter(Kit.kitPacienteId == paciente_id)
    return [_serial(db, k) for k in q.order_by(Kit.kitId.desc()).all()]


@router.post("", response_model=KitOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(get_current_user)])
def criar(dados: KitCreate, db: Session = Depends(get_db), usuario: Usuario = Depends(_pode_editar)):
    if dados.intervalo_dias <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "O intervalo (dias) deve ser maior que zero.")
    kit = Kit(
        kitPacienteId=dados.paciente_id, kitNome=dados.nome,
        kitIntervaloDias=dados.intervalo_dias,
        kitProximaData=dados.data_inicio or date.today(),
        kitAtivo=dados.ativo, kitUsuarioId=usuario.usuId,
    )
    db.add(kit)
    db.flush()
    _sync_itens(db, kit.kitId, dados.itens)
    db.commit()
    db.refresh(kit)
    return _serial(db, kit)


@router.get("/{kit_id}", response_model=KitOut, dependencies=[Depends(get_current_user)])
def obter(kit_id: int, db: Session = Depends(get_db)):
    kit = db.get(Kit, kit_id)
    if kit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kit não encontrado.")
    return _serial(db, kit)


@router.put("/{kit_id}", response_model=KitOut, dependencies=[Depends(_pode_editar)])
def atualizar(kit_id: int, dados: KitUpdate, db: Session = Depends(get_db)):
    kit = db.get(Kit, kit_id)
    if kit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kit não encontrado.")
    if dados.nome is not None:
        kit.kitNome = dados.nome
    if dados.intervalo_dias is not None:
        if dados.intervalo_dias <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "O intervalo (dias) deve ser maior que zero.")
        kit.kitIntervaloDias = dados.intervalo_dias
    if dados.proxima_data is not None:
        kit.kitProximaData = dados.proxima_data
    if dados.ativo is not None:
        kit.kitAtivo = dados.ativo
    if dados.itens is not None:
        _sync_itens(db, kit_id, dados.itens)
    db.commit()
    db.refresh(kit)
    return _serial(db, kit)


@router.delete("/{kit_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(_pode_editar)])
def remover(kit_id: int, db: Session = Depends(get_db)):
    kit = db.get(Kit, kit_id)
    if kit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kit não encontrado.")
    db.delete(kit)
    db.commit()


@router.post("/{kit_id}/gerar", dependencies=[Depends(get_current_user)])
def gerar_agora(kit_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(_pode_editar)):
    """Gera uma requisição imediatamente a partir do kit e reagenda a próxima data."""
    kit = db.get(Kit, kit_id)
    if kit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Kit não encontrado.")
    try:
        req = kit_service.gerar_requisicao_do_kit(db, kit, usuario.usuId)
        db.commit()
    except (requisicao_service.RequisicaoError, EstoqueError) as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    return {"reqId": req.reqId, "proximaData": str(kit.kitProximaData)}


@router.post("/processar", dependencies=[Depends(get_current_user)])
def processar(db: Session = Depends(get_db), usuario: Usuario = Depends(_pode_editar)):
    """Gera as requisições de todos os kits ativos cuja data já chegou (uso pelo agendador)."""
    resultados = kit_service.processar_kits_vencidos(db, usuario.usuId)
    db.commit()
    gerados = [r for r in resultados if r.get("ok")]
    return {"processados": len(gerados), "total": len(resultados), "resultados": resultados}
