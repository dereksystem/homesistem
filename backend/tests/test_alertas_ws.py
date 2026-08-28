"""Testes do canal WebSocket de alertas."""


def test_ws_responde_pong_ao_ping(client, admin):
    """O heartbeat do cliente precisa de resposta para detectar conexão morta."""
    token = admin["Authorization"].split(" ", 1)[1]
    with client.websocket_connect(f"/api/v1/ws/alertas?token={token}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
