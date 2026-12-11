"""Schemas de Grupo de Acesso e Log."""

from pydantic import BaseModel

# Módulos do painel administrativo que um grupo pode liberar.
MODULOS = ["painel", "cadastro", "estoque", "movimentacao", "relatorios", "configuracoes"]


class GrupoAcessoCreate(BaseModel):
    graNome: str
    modulos: list[str] = []


class GrupoAcessoOut(BaseModel):
    graId: int
    graNome: str
    modulos: list[str] = []
