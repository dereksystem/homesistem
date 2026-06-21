"""Testes do motor de estoque e FEFO."""


def test_fefo_consome_validade_mais_proxima(client, admin, criar):
    pid = criar.produto("FEFO Med")
    cedo = criar.lote(pid, "CEDO", "2026-07-01")
    tarde = criar.lote(pid, "TARDE", "2027-01-01")
    criar.entrada(cedo, 10)
    criar.entrada(tarde, 10)

    # Saída FEFO de 15: esvazia o lote que vence cedo e tira 5 do outro.
    r = client.post(
        "/api/v1/estoque/saida-fefo",
        headers=admin,
        json={"produto_id": pid, "local_origem_id": 1, "quantidade": 15},
    )
    assert r.status_code == 201
    movs = r.json()
    assert len(movs) == 2
    assert movs[0]["movLoteId"] == cedo and float(movs[0]["movQuantidade"]) == 10
    assert movs[1]["movLoteId"] == tarde and float(movs[1]["movQuantidade"]) == 5

    saldo = {s["loteNumero"]: s["quantidade"] for s in client.get("/api/v1/estoque/saldo/1", headers=admin).json()}
    assert "CEDO" not in saldo  # zerado
    assert saldo["TARDE"] == 5


def test_saldo_insuficiente_409(client, admin, criar):
    pid = criar.produto("Pouco")
    lote = criar.lote(pid, "L1", "2027-01-01")
    criar.entrada(lote, 3)
    r = client.post(
        "/api/v1/estoque/saida-fefo",
        headers=admin,
        json={"produto_id": pid, "local_origem_id": 1, "quantidade": 10},
    )
    assert r.status_code == 409


def test_alerta_validade(client, admin, criar):
    pid = criar.produto("Vencendo")
    lote = criar.lote(pid, "V1", "2026-07-05")  # ~15 dias (hoje 2026-06-20)
    criar.entrada(lote, 5)
    alertas = client.get("/api/v1/estoque/alertas-validade?dias=30", headers=admin).json()
    assert any(a["loteNumero"] == "V1" for a in alertas)


def test_transferencia_por_lote(client, admin, criar):
    pid = criar.produto("Transf")
    lote = criar.lote(pid, "T1", "2027-01-01")
    criar.entrada(lote, 10)
    _, casa = criar.paciente_com_casa("Joao")
    r = client.post(
        "/api/v1/estoque/transferencia",
        headers=admin,
        json={"lote_id": lote, "local_origem_id": 1, "local_destino_id": casa, "quantidade": 4},
    )
    assert r.status_code == 201
    saldo_casa = {s["loteNumero"]: s["quantidade"] for s in client.get(f"/api/v1/estoque/saldo/{casa}", headers=admin).json()}
    assert saldo_casa["T1"] == 4
