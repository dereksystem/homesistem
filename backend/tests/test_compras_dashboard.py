"""Testes de Pedido de Compra e do resumo do Dashboard."""


def _fornecedor(client, admin):
    return client.post(
        "/api/v1/fornecedores", headers=admin, json={"forNome": "Distrib XYZ", "forCnpj": "1"}
    ).json()["forId"]


def test_pedido_compra_ciclo(client, admin, criar):
    forn = _fornecedor(client, admin)
    pid = criar.produto("Compra Med")
    ped = client.post(
        "/api/v1/pedidos-compra",
        headers=admin,
        json={"fornecedor_id": forn, "itens": [{"produto_id": pid, "quantidade": 50, "valor": 1.9}]},
    ).json()
    assert ped["pcoStatus"] == "ABERTO"
    pid_pedido = ped["pcoId"]

    assert client.post(f"/api/v1/pedidos-compra/{pid_pedido}/receber", headers=admin).json()["pcoStatus"] == "RECEBIDO"
    # Receber de novo é transição inválida.
    assert client.post(f"/api/v1/pedidos-compra/{pid_pedido}/receber", headers=admin).status_code == 409


def test_dashboard_resumo(client, admin, criar):
    pid = criar.produto("Dash Med")
    lote = criar.lote(pid, "DL1", "2027-06-01")
    criar.entrada(lote, 30)
    pac, _ = criar.paciente_com_casa("Carlos")
    rid = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 5}]},
    ).json()["reqId"]
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)

    # Após separar/enviar: estoque saiu da Central e está em trânsito (ainda não na Casa).
    resumo = client.get("/api/v1/dashboard/resumo", headers=admin).json()
    assert resumo["itensFarmacia"] == 25  # 30 - 5 separados
    assert resumo["nasCasas"] == 0        # em trânsito, ainda não recebido
    assert resumo["emTransito"] == 1
    assert resumo["numPacientes"] == 1

    # Após confirmar o recebimento, entra na Casa.
    client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin)
    resumo2 = client.get("/api/v1/dashboard/resumo", headers=admin).json()
    assert resumo2["nasCasas"] == 5
    assert resumo2["emTransito"] == 0
