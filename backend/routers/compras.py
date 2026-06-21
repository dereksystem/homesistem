"""Pedidos de Compra (Fornecedor -> Central). Fluxo opcional/sugerido.

A entrada física no estoque continua sendo feita pela importação de NF-e
(`/nfe/importar`) ou entrada manual; aqui controlamos o pedido em si.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.compra import PedidoCompra, PedidoCompraItem
from models.enums import Perfil
from models.usuario import Usuario
from schemas.compra import PedidoCompraCreate, PedidoCompraOut

router = APIRouter(prefix="/pedidos-compra", tags=["Pedidos de Compra"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)

_TRANSICOES = {"ABERTO": {"RECEBIDO", "CANCELADO"}}


@router.get("", response_model=list[PedidoCompraOut], dependencies=[Depends(get_current_user)])
def listar(status_pedido: str | None = None, db: Session = Depends(get_db)):
    query = db.query(PedidoCompra)
    if status_pedido:
        query = query.filter(PedidoCompra.pcoStatus == status_pedido)
    return query.order_by(PedidoCompra.pcoId.desc()).all()


@router.get("/{pedido_id}", response_model=PedidoCompraOut, dependencies=[Depends(get_current_user)])
def obter(pedido_id: int, db: Session = Depends(get_db)):
    pedido = db.get(PedidoCompra, pedido_id)
    if pedido is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido de compra não encontrado.")
    return pedido


@router.post("", response_model=PedidoCompraOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: PedidoCompraCreate, db: Session = Depends(get_db),
          usuario: Usuario = Depends(get_current_user)):
    pedido = PedidoCompra(
        pcoFornecedorId=dados.fornecedor_id,
        pcoStatus="ABERTO",
        pcoUsuarioId=usuario.usuId,
    )
    db.add(pedido)
    db.flush()
    for item in dados.itens:
        db.add(
            PedidoCompraItem(
                pciPedidoCompraId=pedido.pcoId,
                pciProdutoId=item.produto_id,
                pciQuantidade=item.quantidade,
                pciValor=item.valor,
            )
        )
    db.commit()
    db.refresh(pedido)
    return pedido


def _mudar_status(db: Session, pedido_id: int, novo: str) -> PedidoCompra:
    pedido = db.get(PedidoCompra, pedido_id)
    if pedido is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido de compra não encontrado.")
    if novo not in _TRANSICOES.get(pedido.pcoStatus, set()):
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Transição inválida: {pedido.pcoStatus} -> {novo}."
        )
    pedido.pcoStatus = novo
    db.commit()
    db.refresh(pedido)
    return pedido


@router.post("/{pedido_id}/receber", response_model=PedidoCompraOut, dependencies=[Depends(_pode_editar)])
def receber(pedido_id: int, db: Session = Depends(get_db)):
    """Marca o pedido como RECEBIDO (a entrada de estoque vem da NF-e)."""
    return _mudar_status(db, pedido_id, "RECEBIDO")


@router.post("/{pedido_id}/cancelar", response_model=PedidoCompraOut, dependencies=[Depends(_pode_editar)])
def cancelar(pedido_id: int, db: Session = Depends(get_db)):
    return _mudar_status(db, pedido_id, "CANCELADO")
