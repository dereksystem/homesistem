"""Modelos SQLAlchemy do HomeCare.

Importa todos os modelos para que o metadata da Base os conheça
(necessário para resolver relacionamentos por string e para create_all).
"""

from .acesso import GrupoAcesso, LogAtividade
from .alerta import Alerta
from .compra import PedidoCompra, PedidoCompraItem
from .estoque import EstoqueSaldo, Lote, Movimentacao
from .fornecedor import Fornecedor
from .local import Local
from .paciente import Endereco, Kit, KitItem, Paciente, PacienteTecnico, Receita, ReceitaItem
from .produto import Fabricante, Grupo, Produto, Subgrupo, Unidade
from .requisicao import Requisicao, RequisicaoItem
from .usuario import Usuario

__all__ = [
    "Usuario",
    "Fornecedor",
    "Local",
    "Paciente",
    "Endereco",
    "PacienteTecnico",
    "Receita",
    "ReceitaItem",
    "Kit",
    "KitItem",
    "Unidade",
    "Fabricante",
    "Grupo",
    "Subgrupo",
    "Produto",
    "Lote",
    "EstoqueSaldo",
    "Movimentacao",
    "Requisicao",
    "RequisicaoItem",
    "Alerta",
    "PedidoCompra",
    "PedidoCompraItem",
    "GrupoAcesso",
    "LogAtividade",
]
