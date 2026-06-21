"""Testes dos relatórios gerenciais."""


def _entrega_com_falta(client, admin, criar):
    pid = criar.produto("Med Rel")
    lote = criar.lote(pid, "REL-L1", "2027-06-01")
    criar.entrada(lote, 5)  # central só tem 5
    pac, _ = criar.paciente_com_casa("Paciente Rel")
    rid = client.post("/api/v1/requisicoes", headers=admin,
                      json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 12}]}).json()["reqId"]
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin)  # CONFIRMADO_COM_FALTA
    return rid


def test_relatorio_requisicoes(client, admin, criar):
    _entrega_com_falta(client, admin, criar)
    r = client.get("/api/v1/relatorios/requisicoes", headers=admin).json()
    assert r["total"] >= 1
    assert r["porStatus"].get("CONFIRMADO_COM_FALTA", 0) >= 1


def test_relatorio_entregas(client, admin, criar):
    _entrega_com_falta(client, admin, criar)
    entregas = client.get("/api/v1/relatorios/entregas", headers=admin).json()
    assert len(entregas) == 1
    assert entregas[0]["status"] == "CONFIRMADO_COM_FALTA"
    assert entregas[0]["itensComFalta"] == 1


def test_relatorio_movimentacoes(client, admin, criar):
    _entrega_com_falta(client, admin, criar)
    movs = client.get("/api/v1/relatorios/movimentacoes", headers=admin).json()
    assert len(movs) >= 1
    assert {"tipo", "produtoNome", "quantidade", "dataHora"} <= set(movs[0].keys())


def test_relatorio_movimentacoes_filtro_tipo(client, admin, criar):
    _entrega_com_falta(client, admin, criar)
    saidas = client.get("/api/v1/relatorios/movimentacoes?tipo=SAIDA", headers=admin).json()
    assert all(m["tipo"] == "SAIDA" for m in saidas)
