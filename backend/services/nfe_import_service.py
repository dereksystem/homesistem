"""Importação de NF-e: do XML ao estoque.

Fluxo (entrada com XML), espelhando o mapa de telas:
  1. Parse do XML (utils.nfe_parser)
  2. Vincula/cria o Fornecedor (por CNPJ)
  3. Cadastro automático de Produto (por EAN, senão por nome) + Unidade de apoio
  4. Vínculo de Lote ao produto (por número+validade)
  5. Lança ENTRADA de estoque na Farmácia Central (via estoque_service)

Itens sem grupo <rastro> (sem lote/validade) têm o produto cadastrado, mas a
entrada NÃO é lançada — são devolvidos como "pendentes" para entrada manual.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from models.enums import TipoProduto
from models.estoque import Lote
from models.fornecedor import Fornecedor
from models.local import Local
from models.produto import Produto, Unidade
from services import estoque_service
from utils.nfe_parser import ItemNFe, NotaFiscal, parse_nfe


class NFeImportError(Exception):
    """Erro de negócio durante a importação da NF-e."""


@dataclass
class ResumoImportacao:
    nota_numero: str | None
    fornecedor: str | None
    produtos_criados: int = 0
    lotes_criados: int = 0
    entradas_lancadas: int = 0
    itens_pendentes: list[str] = field(default_factory=list)  # descrições sem lote/validade


def _local_central(db: Session) -> Local:
    central = (
        db.query(Local).filter(Local.locTipo == "CENTRAL", Local.locAtivo == True).first()  # noqa: E712
    )
    if central is None:
        raise NFeImportError("Nenhuma Farmácia Central (Local tipo CENTRAL) cadastrada.")
    return central


def _obter_ou_criar_unidade(db: Session, sigla: str) -> Unidade:
    sigla = (sigla or "UN").upper()[:10]
    unidade = db.query(Unidade).filter(Unidade.uniSigla == sigla).first()
    if unidade is None:
        unidade = Unidade(uniSigla=sigla, uniDescricao=sigla)
        db.add(unidade)
        db.flush()
    return unidade


def _obter_ou_criar_fornecedor(db: Session, nota: NotaFiscal) -> Fornecedor | None:
    if not nota.fornecedor_cnpj and not nota.fornecedor_nome:
        return None
    fornecedor = None
    if nota.fornecedor_cnpj:
        fornecedor = db.query(Fornecedor).filter(Fornecedor.forCnpj == nota.fornecedor_cnpj).first()
    if fornecedor is None:
        fornecedor = Fornecedor(forNome=nota.fornecedor_nome or "Fornecedor NF-e", forCnpj=nota.fornecedor_cnpj)
        db.add(fornecedor)
        db.flush()
    return fornecedor


def _obter_ou_criar_produto(db: Session, item: ItemNFe, resumo: ResumoImportacao) -> Produto:
    produto = None
    if item.ean:
        produto = db.query(Produto).filter(Produto.proEan == item.ean).first()
    if produto is None:
        produto = db.query(Produto).filter(Produto.proNome == item.descricao).first()
    if produto is None:
        unidade = _obter_ou_criar_unidade(db, item.unidade)
        # Heurística: item com rastro (lote/validade) é tratado como medicamento.
        tipo = TipoProduto.MEDICAMENTO if item.lotes else TipoProduto.MATERIAL
        produto = Produto(
            proNome=item.descricao,
            proEan=item.ean,
            proUnidadeId=unidade.uniId,
            proTipo=tipo.value,
        )
        db.add(produto)
        db.flush()
        resumo.produtos_criados += 1
    return produto


def _obter_ou_criar_lote(db: Session, produto: Produto, numero: str, validade, fornecedor_id, resumo) -> Lote:
    lote = (
        db.query(Lote)
        .filter(Lote.lotProdutoId == produto.proId, Lote.lotNumero == numero)
        .first()
    )
    if lote is None:
        lote = Lote(
            lotProdutoId=produto.proId,
            lotNumero=numero,
            lotValidade=validade,
            lotFornecedorId=fornecedor_id,
        )
        db.add(lote)
        db.flush()
        resumo.lotes_criados += 1
    return lote


def importar_nfe(db: Session, xml: bytes | str, usuario_id: int) -> ResumoImportacao:
    """Processa o XML e lança as entradas. O commit fica a cargo do router."""
    nota = parse_nfe(xml)
    central = _local_central(db)
    fornecedor = _obter_ou_criar_fornecedor(db, nota)
    fornecedor_id = fornecedor.forId if fornecedor else None

    resumo = ResumoImportacao(nota_numero=nota.numero, fornecedor=nota.fornecedor_nome)

    for item in nota.itens:
        produto = _obter_ou_criar_produto(db, item, resumo)

        if not item.lotes:
            # Sem lote/validade: produto cadastrado, entrada pendente (manual).
            resumo.itens_pendentes.append(item.descricao)
            continue

        for lote_nfe in item.lotes:
            if lote_nfe.validade is None:
                resumo.itens_pendentes.append(f"{item.descricao} (lote {lote_nfe.numero} sem validade)")
                continue
            lote = _obter_ou_criar_lote(
                db, produto, lote_nfe.numero, lote_nfe.validade, fornecedor_id, resumo
            )
            estoque_service.registrar_entrada(
                db,
                lote_id=lote.lotId,
                local_destino_id=central.locId,
                quantidade=lote_nfe.quantidade,
                usuario_id=usuario_id,
                obs=f"Entrada NF-e {nota.numero or ''}".strip(),
            )
            resumo.entradas_lancadas += 1

    return resumo
