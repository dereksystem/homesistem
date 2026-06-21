"""Testes da máquina de estados da Requisição e baixa por administração."""


def _setup(criar, qtd_central=20):
    pid = criar.produto("Med Req")
    lote = criar.lote(pid, "RL1", "2027-06-01")
    criar.entrada(lote, qtd_central)
    pac, casa = criar.paciente_com_casa("Maria")
    return pid, pac, casa


def test_ciclo_completo(client, admin, criar):
    pid, pac, _ = _setup(criar)
    req = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 8}]},
    ).json()
    rid = req["reqId"]
    assert req["reqStatus"] == "PEDIDO"

    enviar = client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin).json()
    assert enviar["reqStatus"] == "ENVIADO"
    assert float(enviar["itens"][0]["rqiQtdeAtendida"]) == 8
    assert float(enviar["itens"][0]["rqiFalta"]) == 0

    assert client.post(f"/api/v1/requisicoes/{rid}/entregar", headers=admin).json()["reqStatus"] == "ENTREGUE"
    assert client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).json()["reqStatus"] == "CONFIRMADO"

    # Central: 20 - 8 = 12
    saldo = {s["produtoId"]: s["quantidade"] for s in client.get("/api/v1/estoque/saldo/1", headers=admin).json()}
    assert saldo[pid] == 12


def test_falta_gera_alerta(client, admin, criar):
    pid, pac, _ = _setup(criar, qtd_central=5)
    rid = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 12}]},
    ).json()["reqId"]
    enviar = client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin).json()
    assert float(enviar["itens"][0]["rqiQtdeAtendida"]) == 5
    assert float(enviar["itens"][0]["rqiFalta"]) == 7

    client.post(f"/api/v1/requisicoes/{rid}/entregar", headers=admin)
    conf = client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).json()
    assert conf["reqStatus"] == "CONFIRMADO_COM_FALTA"

    alertas = client.get("/api/v1/alertas", headers=admin).json()
    assert any(a["aleTipo"] == "CONFIRMADO_COM_FALTA" for a in alertas)


def test_recusa_estorna_estoque(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=10)
    rid = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 3}]},
    ).json()["reqId"]
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)

    rec = client.post(f"/api/v1/requisicoes/{rid}/recusar", headers=admin, json={"motivo": "teste"}).json()
    assert rec["reqStatus"] == "RECUSADO"
    # Central volta a 10, Casa a 0.
    central = {s["produtoId"]: s["quantidade"] for s in client.get("/api/v1/estoque/saldo/1", headers=admin).json()}
    casa_saldo = client.get(f"/api/v1/estoque/saldo/{casa}", headers=admin).json()
    assert central[pid] == 10
    assert casa_saldo == []


def test_transicao_invalida(client, admin, criar):
    pid, pac, _ = _setup(criar)
    rid = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 1}]},
    ).json()["reqId"]
    # Confirmar direto de PEDIDO -> 409
    assert client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).status_code == 409


def test_requisicao_sem_casa_409(client, admin, criar):
    pid = criar.produto("Sem Casa Med")
    pac = client.post("/api/v1/pacientes", headers=admin, json={"pacNome": "Sem Casa"}).json()["pacId"]
    r = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 1}]},
    )
    assert r.status_code == 409


def test_baixa_por_administracao(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=10)
    # Transfere 6 para a Casa
    rid = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 6}]},
    ).json()["reqId"]
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)

    # Administra 4 -> Casa fica com 2
    r = client.post(
        "/api/v1/requisicoes/administracao",
        headers=admin,
        json={"paciente_id": pac, "produto_id": pid, "quantidade": 4},
    )
    assert r.status_code == 201
    casa_saldo = {s["produtoId"]: s["quantidade"] for s in client.get(f"/api/v1/estoque/saldo/{casa}", headers=admin).json()}
    assert casa_saldo[pid] == 2
