"""Operações e consultas de estoque: saldo, movimentações, FEFO e alertas de validade."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil, TipoMovimentacao
from models.estoque import Movimentacao
from models.usuario import Usuario
from schemas.estoque import (
    AjusteIn,
    AlertaValidadeOut,
    EntradaIn,
    LoteVencidoOut,
    MovimentacaoOut,
    QuarentenaIn,
    SaidaFefoIn,
    SaldoItemOut,
    SaldoQuarentenaOut,
    TransferenciaFefoIn,
    TransferenciaLoteIn,
)
from services import estoque_service
from services.estoque_service import EstoqueError

router = APIRouter(prefix="/estoque", tags=["Estoque"])

_pode_operar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


def _commit_ou_erro(db: Session):
    """Commit que converte erro de regra de negócio em HTTP 409."""
    try:
        db.commit()
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))


def _montar_saldo(linhas) -> list[SaldoItemOut]:
    """Converte as tuplas (saldo, lote, produto) do serviço em SaldoItemOut."""
    return [
        SaldoItemOut(
            localId=s.estLocalId, loteId=lote.lotId, loteNumero=lote.lotNumero,
            validade=lote.lotValidade, produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade),
        )
        for s, lote, prod in linhas
    ]


# --------------------------------------------------------------------------- #
# Consultas
# --------------------------------------------------------------------------- #
@router.get("/saldo/{local_id}", response_model=list[SaldoItemOut],
            dependencies=[Depends(get_current_user)])
def saldo(local_id: int, db: Session = Depends(get_db)):
    return _montar_saldo(estoque_service.saldo_por_local(db, local_id))


@router.get("/alertas-validade", response_model=list[AlertaValidadeOut],
            dependencies=[Depends(get_current_user)])
def alertas_validade(dias: int = 30, db: Session = Depends(get_db)):
    hoje = date.today()
    linhas = estoque_service.alertas_validade(db, dias=dias)
    return [
        AlertaValidadeOut(
            localId=s.estLocalId, loteId=lote.lotId, loteNumero=lote.lotNumero,
            validade=lote.lotValidade, produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade), diasParaVencer=(lote.lotValidade - hoje).days,
        )
        for s, lote, prod in linhas
    ]


@router.get("/movimentacoes", response_model=list[MovimentacaoOut],
            dependencies=[Depends(get_current_user)])
def movimentacoes(lote_id: int | None = None, local_id: int | None = None,
                  limite: int = 200, db: Session = Depends(get_db)):
    query = db.query(Movimentacao)
    if lote_id is not None:
        query = query.filter(Movimentacao.movLoteId == lote_id)
    if local_id is not None:
        query = query.filter(
            (Movimentacao.movOrigemLocalId == local_id)
            | (Movimentacao.movDestinoLocalId == local_id)
        )
    return query.order_by(Movimentacao.movDataHora.desc()).limit(limite).all()


# --------------------------------------------------------------------------- #
# Operações
# --------------------------------------------------------------------------- #
@router.post("/entrada", response_model=MovimentacaoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_operar)])
def entrada(dados: EntradaIn, db: Session = Depends(get_db),
            usuario: Usuario = Depends(get_current_user)):
    """Entrada manual de estoque (entrada sem XML / ajuste de inventário positivo)."""
    try:
        mov = estoque_service.registrar_entrada(
            db, lote_id=dados.lote_id, local_destino_id=dados.local_destino_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId, obs=dados.obs,
        )
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    db.refresh(mov)
    return mov


@router.post("/ajuste", response_model=MovimentacaoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_operar)])
def ajuste(dados: AjusteIn, db: Session = Depends(get_db),
           usuario: Usuario = Depends(get_current_user)):
    try:
        mov = estoque_service.registrar_ajuste(
            db, lote_id=dados.lote_id, local_id=dados.local_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId, obs=dados.obs,
        )
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    db.refresh(mov)
    return mov


@router.post("/transferencia", response_model=MovimentacaoOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_operar)])
def transferencia(dados: TransferenciaLoteIn, db: Session = Depends(get_db),
                  usuario: Usuario = Depends(get_current_user)):
    """Transferência de um lote específico entre locais."""
    try:
        mov = estoque_service.registrar_transferencia(
            db, lote_id=dados.lote_id, local_origem_id=dados.local_origem_id,
            local_destino_id=dados.local_destino_id, quantidade=dados.quantidade,
            usuario_id=usuario.usuId, obs=dados.obs,
        )
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    db.refresh(mov)
    return mov


@router.post("/transferencia-fefo", response_model=list[MovimentacaoOut],
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_operar)])
def transferencia_fefo(dados: TransferenciaFefoIn, db: Session = Depends(get_db),
                       usuario: Usuario = Depends(get_current_user)):
    """Transferência por produto — o sistema escolhe os lotes por FEFO."""
    try:
        movs = estoque_service.saida_fefo(
            db, produto_id=dados.produto_id, local_origem_id=dados.local_origem_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId,
            tipo=TipoMovimentacao.TRANSFERENCIA, local_destino_id=dados.local_destino_id,
            obs=dados.obs,
        ).movimentacoes
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    for m in movs:
        db.refresh(m)
    return movs


@router.post("/saida-fefo", response_model=list[MovimentacaoOut],
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_operar)])
def saida_fefo(dados: SaidaFefoIn, db: Session = Depends(get_db),
               usuario: Usuario = Depends(get_current_user)):
    """Saída por produto priorizando a validade mais próxima (FEFO)."""
    try:
        movs = estoque_service.saida_fefo(
            db, produto_id=dados.produto_id, local_origem_id=dados.local_origem_id,
            quantidade=dados.quantidade, usuario_id=usuario.usuId,
            tipo=TipoMovimentacao.SAIDA, obs=dados.obs,
        ).movimentacoes
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    for m in movs:
        db.refresh(m)
    return movs


# --------------------------------------------------------------------------- #
# Quarentena de lote vencido
# --------------------------------------------------------------------------- #
@router.get("/vencidos", response_model=list[LoteVencidoOut],
            dependencies=[Depends(get_current_user)])
def vencidos(local_id: int, db: Session = Depends(get_db)):
    """Lotes vencidos que ainda têm saldo no local informado."""
    hoje = date.today()
    return [
        LoteVencidoOut(
            loteId=lote.lotId, loteNumero=lote.lotNumero, validade=lote.lotValidade,
            produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade), diasVencido=(hoje - lote.lotValidade).days,
        )
        for s, lote, prod in estoque_service.lotes_vencidos_no_local(db, local_id)
    ]


@router.post("/quarentena", response_model=list[MovimentacaoOut],
             status_code=status.HTTP_201_CREATED, dependencies=[Depends(_pode_operar)])
def bloquear(dados: QuarentenaIn, db: Session = Depends(get_db),
             usuario: Usuario = Depends(get_current_user)):
    """Confirma a retirada física de lotes vencidos e os move para a quarentena."""
    movs = []
    try:
        for item in dados.itens:
            movs.append(estoque_service.enviar_para_quarentena(
                db, local_origem_id=dados.local_origem_id, lote_id=item.lote_id,
                quantidade=item.quantidade, usuario_id=usuario.usuId, obs=dados.obs,
            ))
    except EstoqueError as e:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(e))
    _commit_ou_erro(db)
    for m in movs:
        db.refresh(m)
    return movs


@router.get("/quarentena", response_model=list[SaldoQuarentenaOut],
            dependencies=[Depends(_pode_operar)])
def saldo_quarentena(db: Session = Depends(get_db)):
    """Saldo em quarentena COM procedência — é o relatório de descarte.

    A procedência não é enfeite: é o que justifica a quarentena ser um Local
    global em vez de um status de lote. Sem ela, o relatório não diz de qual
    farmácia ou de qual casa o material bloqueado saiu.
    """
    quarentena = estoque_service.local_quarentena(db)
    procedencias = estoque_service.procedencia_da_quarentena(db, quarentena.locId)
    return [
        SaldoQuarentenaOut(
            localId=s.estLocalId, loteId=lote.lotId, loteNumero=lote.lotNumero,
            validade=lote.lotValidade, produtoId=prod.proId, produtoNome=prod.proNome,
            quantidade=float(s.estQuantidade),
            procedencia=procedencias.get(lote.lotId, []),
        )
        for s, lote, prod in estoque_service.saldo_por_local(db, quarentena.locId)
    ]
