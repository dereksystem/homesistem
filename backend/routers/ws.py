"""Endpoint WebSocket de alertas em tempo real para a Coordenação."""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from core.security import decodificar_token
from services.ws_manager import gerenciador

router = APIRouter()

_PERFIS_COORDENACAO = {"ADMINISTRADOR", "FARMACEUTICO"}


@router.websocket("/ws/alertas")
async def ws_alertas(ws: WebSocket, token: str = ""):
    """Conexão de alertas. Autentica pelo token JWT passado em ?token=.

    Apenas perfis da Coordenação (Administrador/Farmacêutico) podem ouvir.
    """
    try:
        payload = decodificar_token(token)
        perfil = payload.get("perfil")
    except Exception:
        await ws.close(code=1008)
        return
    if perfil not in _PERFIS_COORDENACAO:
        await ws.close(code=1008)
        return

    await gerenciador.conectar(ws)
    try:
        # Mantém a conexão viva; mensagens do cliente são ignoradas.
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        gerenciador.desconectar(ws)
