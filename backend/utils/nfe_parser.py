"""Parser de XML de NF-e (modelo 55, layout nacional 4.00).

Extrai o fornecedor (emitente) e os itens da nota, incluindo os lotes/validades
quando presentes no grupo <rastro> (obrigatório para medicamentos).

Uso:
    nota = parse_nfe(xml_bytes)
    nota.fornecedor_nome, nota.itens[0].lotes[0].validade, ...
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import date, datetime


@dataclass
class LoteNFe:
    numero: str
    quantidade: float
    validade: date | None = None
    fabricacao: date | None = None


@dataclass
class ItemNFe:
    codigo: str            # cProd (código do fornecedor)
    descricao: str         # xProd
    ean: str | None        # cEAN/cEANTrib (código de barras)
    unidade: str           # uCom
    quantidade: float      # qCom
    valor_unitario: float  # vUnCom
    valor_total: float     # vProd
    lotes: list[LoteNFe] = field(default_factory=list)


@dataclass
class NotaFiscal:
    numero: str | None
    chave: str | None
    fornecedor_cnpj: str | None
    fornecedor_nome: str | None
    emissao: date | None
    itens: list[ItemNFe] = field(default_factory=list)


class NFeParseError(Exception):
    """XML inválido ou fora do layout de NF-e esperado."""


def _strip_namespaces(xml_text: str) -> str:
    """Remove namespaces (xmlns) para simplificar as buscas por tag."""
    xml_text = re.sub(r'\sxmlns(:\w+)?="[^"]+"', "", xml_text, count=0)
    xml_text = re.sub(r"<(/?)\w+:", r"<\1", xml_text)  # remove prefixos tipo nfe:
    return xml_text


def _texto(elem, tag: str) -> str | None:
    achado = elem.find(tag)
    return achado.text.strip() if achado is not None and achado.text else None


def _data(valor: str | None) -> date | None:
    """Converte 'AAAA-MM-DD' (ou com horário/fuso) em date."""
    if not valor:
        return None
    try:
        return datetime.fromisoformat(valor.replace("Z", "")).date()
    except ValueError:
        try:
            return datetime.strptime(valor[:10], "%Y-%m-%d").date()
        except ValueError:
            return None


def _float(valor: str | None) -> float:
    try:
        return float(valor) if valor is not None else 0.0
    except ValueError:
        return 0.0


def parse_nfe(xml: bytes | str) -> NotaFiscal:
    """Faz o parse de uma NF-e e devolve uma estrutura tipada."""
    texto = xml.decode("utf-8", errors="replace") if isinstance(xml, bytes) else xml
    try:
        raiz = ET.fromstring(_strip_namespaces(texto))
    except ET.ParseError as e:
        raise NFeParseError(f"XML inválido: {e}") from e

    inf = raiz.find(".//infNFe")
    if inf is None:
        raise NFeParseError("Não foi encontrado o elemento infNFe (não é uma NF-e válida).")

    chave = inf.get("Id", "").replace("NFe", "") or None
    ide = inf.find("ide")
    emit = inf.find("emit")

    nota = NotaFiscal(
        numero=_texto(ide, "nNF") if ide is not None else None,
        chave=chave,
        fornecedor_cnpj=_texto(emit, "CNPJ") if emit is not None else None,
        fornecedor_nome=_texto(emit, "xNome") if emit is not None else None,
        emissao=_data(_texto(ide, "dhEmi") or _texto(ide, "dEmi")) if ide is not None else None,
    )

    for det in inf.findall("det"):
        prod = det.find("prod")
        if prod is None:
            continue
        ean = _texto(prod, "cEAN") or _texto(prod, "cEANTrib")
        if ean in ("SEM GTIN", "", None):
            ean = None
        item = ItemNFe(
            codigo=_texto(prod, "cProd") or "",
            descricao=_texto(prod, "xProd") or "",
            ean=ean,
            unidade=_texto(prod, "uCom") or "UN",
            quantidade=_float(_texto(prod, "qCom")),
            valor_unitario=_float(_texto(prod, "vUnCom")),
            valor_total=_float(_texto(prod, "vProd")),
        )
        # Grupo <rastro>: lote, validade e fabricação (medicamentos).
        for rastro in prod.findall("rastro"):
            item.lotes.append(
                LoteNFe(
                    numero=_texto(rastro, "nLote") or "S/L",
                    quantidade=_float(_texto(rastro, "qLote")) or item.quantidade,
                    validade=_data(_texto(rastro, "dVal")),
                    fabricacao=_data(_texto(rastro, "dFab")),
                )
            )
        nota.itens.append(item)

    return nota
