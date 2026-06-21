"""Relatórios gerenciais (Coordenação)."""

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session, aliased

from auth.dependencies import require_perfil
from core.database import get_db
from models.enums import Perfil
from models.estoque import Lote, Movimentacao
from models.local import Local
from models.paciente import Paciente
from models.produto import Produto
from models.requisicao import Requisicao
from models.usuario import Usuario

router = APIRouter(prefix="/relatorios", tags=["Relatórios"])

_coordenacao = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


@router.get("/requisicoes", dependencies=[Depends(_coordenacao)])
def requisicoes(db: Session = Depends(get_db)):
    """Controle de requisições: contagem por status."""
    linhas = db.query(Requisicao.reqStatus, func.count()).group_by(Requisicao.reqStatus).all()
    por_status = {status: total for status, total in linhas}
    return {"porStatus": por_status, "total": sum(por_status.values())}


@router.get("/entregas", dependencies=[Depends(_coordenacao)])
def entregas(db: Session = Depends(get_db)):
    """Pedidos entregues, separando os que tiveram falta dos completos."""
    reqs = (
        db.query(Requisicao, Paciente)
        .join(Paciente, Paciente.pacId == Requisicao.reqPacienteId)
        .filter(Requisicao.reqStatus.in_(["CONFIRMADO", "CONFIRMADO_COM_FALTA"]))
        .order_by(Requisicao.reqId.desc())
        .all()
    )
    resultado = []
    for req, paciente in reqs:
        com_falta = sum(1 for i in req.itens if float(i.rqiFalta or 0) > 0)
        resultado.append(
            {
                "reqId": req.reqId,
                "paciente": paciente.pacNome,
                "status": req.reqStatus,
                "itens": len(req.itens),
                "itensComFalta": com_falta,
                "dataEntrega": str(req.reqDataEntrega) if req.reqDataEntrega else None,
            }
        )
    return resultado


@router.get("/movimentacoes", dependencies=[Depends(_coordenacao)])
def movimentacoes(tipo: str | None = None, limite: int = 200, db: Session = Depends(get_db)):
    """Movimentação de produtos (livro-razão) com nomes de produto, locais e usuário."""
    Origem = aliased(Local)
    Destino = aliased(Local)
    query = (
        db.query(Movimentacao, Lote, Produto, Usuario, Origem, Destino)
        .join(Lote, Lote.lotId == Movimentacao.movLoteId)
        .join(Produto, Produto.proId == Lote.lotProdutoId)
        .join(Usuario, Usuario.usuId == Movimentacao.movUsuarioId)
        .outerjoin(Origem, Origem.locId == Movimentacao.movOrigemLocalId)
        .outerjoin(Destino, Destino.locId == Movimentacao.movDestinoLocalId)
    )
    if tipo:
        query = query.filter(Movimentacao.movTipo == tipo)
    linhas = query.order_by(Movimentacao.movDataHora.desc()).limit(limite).all()
    return [
        {
            "movId": mov.movId,
            "tipo": mov.movTipo,
            "produtoNome": prod.proNome,
            "loteNumero": lote.lotNumero,
            "quantidade": float(mov.movQuantidade),
            "origem": origem.locNome if origem else None,
            "destino": destino.locNome if destino else None,
            "usuario": usuario.usuNome,
            "dataHora": str(mov.movDataHora),
        }
        for mov, lote, prod, usuario, origem, destino in linhas
    ]
