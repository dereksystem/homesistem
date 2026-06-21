"""Schema de Alerta (Coordenação)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AlertaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    aleId: int
    aleTipo: str
    aleRequisicaoId: int | None = None
    aleMensagem: str
    aleLido: bool
    aleDataHora: datetime | None = None
    aleDestinoPerfil: str
