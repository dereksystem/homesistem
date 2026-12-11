"""CRUD de Produtos: grid paginado (busca/filtros/estoque), princípios ativos (M:N),
estoque/lotes do produto e busca por EAN (scanner)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import Date, cast, func, or_
from sqlalchemy.orm import Session, aliased

from auth.dependencies import get_current_user, require_perfil
from core.database import get_db
from models.enums import Perfil
from models.estoque import EstoqueSaldo, Lote, Movimentacao
from models.local import Local
from models.paciente import Paciente, Perda
from models.produto import Produto, ProdutoPrincipio
from models.usuario import Usuario
from schemas.produto import (
    ProdutoCreate,
    ProdutoDetalhe,
    ProdutoGridItem,
    ProdutoGridOut,
    ProdutoOut,
    ProdutoUpdate,
)

router = APIRouter(prefix="/produtos", tags=["Produtos"])

_pode_editar = require_perfil(Perfil.ADMINISTRADOR, Perfil.FARMACEUTICO)


def _sync_principios(db: Session, produto_id: int, ids) -> None:
    """Sincroniza o vínculo M:N Produto<->PrincipioAtivo com a lista `ids`."""
    if ids is None:
        return
    desejados = set(ids)
    existentes = db.query(ProdutoPrincipio).filter(ProdutoPrincipio.prpProdutoId == produto_id).all()
    atuais = {e.prpPrincipioId for e in existentes}
    for e in existentes:
        if e.prpPrincipioId not in desejados:
            db.delete(e)
    for pid in desejados - atuais:
        db.add(ProdutoPrincipio(prpProdutoId=produto_id, prpPrincipioId=pid))


@router.get("", response_model=list[ProdutoOut], dependencies=[Depends(get_current_user)])
def listar(db: Session = Depends(get_db)):
    """Lista simples (usada pelo scanner, pedidos, prescrição, etc.)."""
    return db.query(Produto).order_by(Produto.proNome).all()


@router.get("/grid", response_model=ProdutoGridOut, dependencies=[Depends(get_current_user)])
def grid(busca: str | None = None, grupo_id: int | None = None, subgrupo_id: int | None = None,
         ativo: bool | None = None, estoque: str | None = None,
         pagina: int = 1, por_pagina: int = 20, db: Session = Depends(get_db)):
    """Grid paginado de produtos, com busca, filtros e total de estoque por produto."""
    estoque_sub = (
        db.query(
            Lote.lotProdutoId.label("pid"),
            func.coalesce(func.sum(EstoqueSaldo.estQuantidade), 0).label("tot"),
        )
        .outerjoin(EstoqueSaldo, EstoqueSaldo.estLoteId == Lote.lotId)
        .group_by(Lote.lotProdutoId)
        .subquery()
    )
    tot_col = func.coalesce(estoque_sub.c.tot, 0)
    query = db.query(Produto, tot_col.label("tot")).outerjoin(
        estoque_sub, estoque_sub.c.pid == Produto.proId
    )
    if busca:
        termo = f"%{busca.strip()}%"
        query = query.filter(or_(Produto.proNome.ilike(termo), Produto.proEan.ilike(termo)))
    if grupo_id is not None:
        query = query.filter(Produto.proGrupoId == grupo_id)
    if subgrupo_id is not None:
        query = query.filter(Produto.proSubgrupoId == subgrupo_id)
    if ativo is not None:
        query = query.filter(Produto.proAtivo == ativo)
    if estoque == "com":
        query = query.filter(tot_col > 0)
    elif estoque == "sem":
        query = query.filter(tot_col <= 0)

    total = query.count()
    por_pagina = max(1, min(por_pagina, 200))
    pagina = max(1, pagina)
    linhas = (
        query.order_by(Produto.proNome)
        .offset((pagina - 1) * por_pagina)
        .limit(por_pagina)
        .all()
    )
    itens = [
        ProdutoGridItem(
            proId=p.proId, proNome=p.proNome, proEan=p.proEan, proTipo=p.proTipo,
            proAtivo=p.proAtivo, proGrupoId=p.proGrupoId, proSubgrupoId=p.proSubgrupoId,
            proFormaId=p.proFormaId, proConcentracao=p.proConcentracao, estoqueTotal=float(tot),
        )
        for p, tot in linhas
    ]
    return ProdutoGridOut(total=total, pagina=pagina, por_pagina=por_pagina, itens=itens)


@router.get("/por-ean/{ean}", response_model=ProdutoOut, dependencies=[Depends(get_current_user)])
def obter_por_ean(ean: str, db: Session = Depends(get_db)):
    """Busca por código de barras — usado pelo scanner do enfermeiro."""
    produto = db.query(Produto).filter(Produto.proEan == ean).first()
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nenhum produto com este EAN.")
    return produto


@router.get("/{produto_id}/estoque", dependencies=[Depends(get_current_user)])
def estoque_produto(produto_id: int, db: Session = Depends(get_db)):
    """Estoque do medicamento: total, última entrada e todos os lotes (validade/entrada)."""
    if db.get(Produto, produto_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    lotes = db.query(Lote).filter(Lote.lotProdutoId == produto_id).all()
    saldo_rows = (
        db.query(EstoqueSaldo.estLoteId, func.coalesce(func.sum(EstoqueSaldo.estQuantidade), 0))
        .join(Lote, Lote.lotId == EstoqueSaldo.estLoteId)
        .filter(Lote.lotProdutoId == produto_id)
        .group_by(EstoqueSaldo.estLoteId)
        .all()
    )
    saldo = {lid: float(q) for lid, q in saldo_rows}
    ult = (
        db.query(func.max(Movimentacao.movDataHora))
        .join(Lote, Lote.lotId == Movimentacao.movLoteId)
        .filter(Lote.lotProdutoId == produto_id, Movimentacao.movTipo == "ENTRADA")
        .scalar()
    )
    hoje = date.today()
    total = 0.0
    itens = []
    for lote in lotes:
        q = saldo.get(lote.lotId, 0.0)
        total += q
        dias = (lote.lotValidade - hoje).days
        itens.append({
            "loteId": lote.lotId,
            "loteNumero": lote.lotNumero,
            "validade": str(lote.lotValidade),
            "dataEntrada": str(lote.lotCriadoEm) if lote.lotCriadoEm else None,
            "quantidade": q,
            "diasParaVencer": dias,
            "vencido": dias < 0,
            "proximoVencimento": q > 0 and dias <= 30,
        })
    # Lotes em alerta (estoque + vencendo) primeiro; depois por validade.
    itens.sort(key=lambda i: (not i["proximoVencimento"], i["validade"]))
    if ult is None and lotes:
        ult = max((lote.lotCriadoEm for lote in lotes if lote.lotCriadoEm), default=None)
    return {
        "estoqueTotal": total,
        "ultimaEntrada": str(ult) if ult else None,
        "alertaVencimento": sum(1 for i in itens if i["proximoVencimento"]),
        "lotes": itens,
    }


@router.get("/{produto_id}/perdas", dependencies=[Depends(get_current_user)])
def perdas_produto(produto_id: int, inicio: date | None = None, fim: date | None = None,
                   paciente_id: int | None = None, db: Session = Depends(get_db)):
    """Perdas de dosagem deste produto em todos os pacientes (data, dosagem, paciente, enfermeiro).

    Filtros opcionais: período (`inicio`/`fim`) e `paciente_id`.
    """
    if db.get(Produto, produto_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    query = (
        db.query(Perda, Paciente, Usuario)
        .join(Paciente, Paciente.pacId == Perda.perPacienteId)
        .outerjoin(Usuario, Usuario.usuId == Perda.perUsuarioId)
        .filter(Perda.perProdutoId == produto_id)
    )
    if inicio is not None:
        query = query.filter(Perda.perData >= inicio)
    if fim is not None:
        query = query.filter(Perda.perData <= fim)
    if paciente_id is not None:
        query = query.filter(Perda.perPacienteId == paciente_id)
    linhas = query.order_by(Perda.perData.desc(), Perda.perId.desc()).all()

    itens = [
        {
            "perId": perda.perId,
            "data": str(perda.perData) if perda.perData else None,
            "quantidade": float(perda.perQuantidade),
            "motivo": perda.perMotivo,
            "pacienteId": perda.perPacienteId,
            "pacienteNome": pac.pacNome,
            "usuario": usu.usuNome if usu else None,
        }
        for perda, pac, usu in linhas
    ]
    return {
        "total": len(itens),
        "totalQuantidade": sum(i["quantidade"] for i in itens),
        "itens": itens,
    }


@router.get("/{produto_id}/movimentacoes", dependencies=[Depends(get_current_user)])
def movimentacoes_produto(produto_id: int, inicio: date | None = None, fim: date | None = None,
                          tipo: str | None = None, limite: int = 300, db: Session = Depends(get_db)):
    """Movimentações de estoque do produto (entradas/envios/baixas/perdas/ajustes) com lote,
    origem/destino, usuário e nº da requisição.

    Filtros opcionais: período (`inicio`/`fim` pela data do movimento) e `tipo`.
    """
    if db.get(Produto, produto_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    Origem = aliased(Local)
    Destino = aliased(Local)
    query = (
        db.query(Movimentacao, Lote, Usuario, Origem, Destino)
        .join(Lote, Lote.lotId == Movimentacao.movLoteId)
        .join(Usuario, Usuario.usuId == Movimentacao.movUsuarioId)
        .outerjoin(Origem, Origem.locId == Movimentacao.movOrigemLocalId)
        .outerjoin(Destino, Destino.locId == Movimentacao.movDestinoLocalId)
        .filter(Lote.lotProdutoId == produto_id)
    )
    if inicio is not None:
        query = query.filter(cast(Movimentacao.movDataHora, Date) >= inicio)
    if fim is not None:
        query = query.filter(cast(Movimentacao.movDataHora, Date) <= fim)
    if tipo:
        query = query.filter(Movimentacao.movTipo == tipo)
    limite = max(1, min(limite, 1000))
    linhas = (
        query.order_by(Movimentacao.movDataHora.desc(), Movimentacao.movId.desc())
        .limit(limite)
        .all()
    )

    itens = [
        {
            "movId": mov.movId,
            "tipo": mov.movTipo,
            "quantidade": float(mov.movQuantidade),
            "loteNumero": lote.lotNumero,
            "validade": str(lote.lotValidade) if lote.lotValidade else None,
            "origem": origem.locNome if origem else None,
            "destino": destino.locNome if destino else None,
            "usuario": usuario.usuNome,
            "requisicaoId": mov.movRequisicaoId,
            "dataHora": str(mov.movDataHora) if mov.movDataHora else None,
            "obs": mov.movObs,
        }
        for mov, lote, usuario, origem, destino in linhas
    ]
    # Contagem por tipo (para os chips de resumo no topo da aba).
    porTipo: dict[str, int] = {}
    for i in itens:
        porTipo[i["tipo"]] = porTipo.get(i["tipo"], 0) + 1
    return {"total": len(itens), "porTipo": porTipo, "itens": itens}


@router.get("/{produto_id}", response_model=ProdutoDetalhe, dependencies=[Depends(get_current_user)])
def obter(produto_id: int, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    return produto


@router.post("", response_model=ProdutoDetalhe, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_pode_editar)])
def criar(dados: ProdutoCreate, db: Session = Depends(get_db)):
    if dados.proEan and db.query(Produto).filter(Produto.proEan == dados.proEan).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe produto com este EAN.")
    payload = dados.model_dump(exclude={"principio_ids"})
    payload["proTipo"] = dados.proTipo.value
    produto = Produto(**payload)
    db.add(produto)
    db.flush()
    _sync_principios(db, produto.proId, dados.principio_ids)
    db.commit()
    db.refresh(produto)
    return produto


@router.put("/{produto_id}", response_model=ProdutoDetalhe, dependencies=[Depends(_pode_editar)])
def atualizar(produto_id: int, dados: ProdutoUpdate, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    alteracoes = dados.model_dump(exclude_unset=True, exclude={"principio_ids"})
    if "proTipo" in alteracoes and alteracoes["proTipo"] is not None:
        alteracoes["proTipo"] = dados.proTipo.value
    for campo, valor in alteracoes.items():
        setattr(produto, campo, valor)
    if dados.principio_ids is not None:
        _sync_principios(db, produto_id, dados.principio_ids)
    db.commit()
    db.refresh(produto)
    return produto


@router.delete("/{produto_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[Depends(_pode_editar)])
def desativar(produto_id: int, db: Session = Depends(get_db)):
    produto = db.get(Produto, produto_id)
    if produto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado.")
    produto.proAtivo = False
    db.commit()
