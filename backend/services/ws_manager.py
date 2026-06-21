"""Gerenciador de conexões WebSocket para alertas em tempo real (Coordenação).

Mantém as conexões ativas em memória e permite broadcast a partir de código
síncrono (as rotas REST são sync) via `broadcast`, que agenda o envio no loop.
"""

import asyncio

from fastapi import WebSocket


class GerenciadorWS:
    def __init__(self) -> None:
        self._conexoes: set[WebSocket] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    async def conectar(self, ws: WebSocket) -> None:
        await ws.accept()
        self._conexoes.add(ws)
        self._loop = asyncio.get_running_loop()

    def desconectar(self, ws: WebSocket) -> None:
        self._conexoes.discard(ws)

    async def _enviar_todos(self, mensagem: dict) -> None:
        mortos = []
        for ws in list(self._conexoes):
            try:
                await ws.send_json(mensagem)
            except Exception:
                mortos.append(ws)
        for ws in mortos:
            self._conexoes.discard(ws)

    def broadcast(self, mensagem: dict) -> None:
        """Envia a mensagem a todos os conectados. Seguro chamar de rota síncrona."""
        if self._loop and self._conexoes:
            asyncio.run_coroutine_threadsafe(self._enviar_todos(mensagem), self._loop)


gerenciador = GerenciadorWS()
