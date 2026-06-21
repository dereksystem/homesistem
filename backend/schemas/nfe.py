"""Schema de resposta da importação de NF-e."""

from pydantic import BaseModel


class ResumoImportacaoOut(BaseModel):
    nota_numero: str | None
    fornecedor: str | None
    produtos_criados: int
    lotes_criados: int
    entradas_lancadas: int
    itens_pendentes: list[str]
