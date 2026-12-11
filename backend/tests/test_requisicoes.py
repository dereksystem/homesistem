"""Testes da máquina de estados (separação + em trânsito) e administração."""


def _setup(criar, qtd_central=20):
    pid = criar.produto("Med Req")
    lote = criar.lote(pid, "RL1", "2027-06-01")
    criar.entrada(lote, qtd_central)
    pac, casa = criar.paciente_com_casa("Maria")
    return pid, pac, casa


def _saldo(client, admin, local_id, pid):
    linhas = [s for s in client.get(f"/api/v1/estoque/saldo/{local_id}", headers=admin).json() if s["produtoId"] == pid]
    return linhas[0]["quantidade"] if linhas else 0


def _pedido(client, admin, pac, pid, qtd):
    return client.post("/api/v1/requisicoes", headers=admin,
                       json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": qtd}]}).json()["reqId"]


def test_separacao_deixa_em_transito(client, admin, criar):
    """Na separação o estoque sai da Central (FEFO) e fica em trânsito (não na Casa)."""
    pid, pac, casa = _setup(criar, qtd_central=20)
    rid = _pedido(client, admin, pac, pid, 8)
    sep = client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin).json()
    assert sep["reqStatus"] == "SEPARADO"
    assert float(sep["itens"][0]["rqiQtdeEnviada"]) == 8
    assert _saldo(client, admin, 1, pid) == 12     # Central debitada na separação
    assert _saldo(client, admin, casa, pid) == 0   # ainda em trânsito
    enviar = client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin).json()
    assert enviar["reqStatus"] == "ENVIADO"


def test_enviar_sem_separar_falha(client, admin, criar):
    pid, pac, _ = _setup(criar)
    rid = _pedido(client, admin, pac, pid, 5)
    assert client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin).status_code == 409


def test_ciclo_completo_confirmar(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=20)
    rid = _pedido(client, admin, pac, pid, 8)
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/entregar", headers=admin)
    conf = client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).json()
    assert conf["reqStatus"] == "CONFIRMADO"
    assert _saldo(client, admin, casa, pid) == 8
    assert _saldo(client, admin, 1, pid) == 12


def test_recebimento_item_a_item_com_falta(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=20)
    rid = _pedido(client, admin, pac, pid, 10)
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    receb = client.post(f"/api/v1/requisicoes/{rid}/receber", headers=admin,
                        json={"itens": [{"produto_id": pid, "quantidade_recebida": 7}]}).json()
    assert receb["reqStatus"] == "CONFIRMADO_COM_FALTA"
    assert float(receb["itens"][0]["rqiFalta"]) == 3
    assert _saldo(client, admin, casa, pid) == 7
    assert any(a["aleTipo"] == "CONFIRMADO_COM_FALTA" for a in client.get("/api/v1/alertas", headers=admin).json())


def test_receber_mais_que_enviado_falha(client, admin, criar):
    pid, pac, _ = _setup(criar, qtd_central=20)
    rid = _pedido(client, admin, pac, pid, 5)
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    r = client.post(f"/api/v1/requisicoes/{rid}/receber", headers=admin,
                    json={"itens": [{"produto_id": pid, "quantidade_recebida": 9}]})
    assert r.status_code == 409


def test_falta_na_separacao(client, admin, criar):
    """Central só tem 5; solicita 12 -> separa 5; confirma -> falta 7."""
    pid, pac, casa = _setup(criar, qtd_central=5)
    rid = _pedido(client, admin, pac, pid, 12)
    sep = client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin).json()
    assert float(sep["itens"][0]["rqiQtdeEnviada"]) == 5
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    conf = client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).json()
    assert conf["reqStatus"] == "CONFIRMADO_COM_FALTA"
    assert float(conf["itens"][0]["rqiFalta"]) == 7
    assert _saldo(client, admin, casa, pid) == 5


def test_recusa_estorna(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=10)
    rid = _pedido(client, admin, pac, pid, 3)
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)  # Central 7, em trânsito 3
    rec = client.post(f"/api/v1/requisicoes/{rid}/recusar", headers=admin, json={"motivo": "x"}).json()
    assert rec["reqStatus"] == "RECUSADO"
    assert _saldo(client, admin, 1, pid) == 10
    assert _saldo(client, admin, casa, pid) == 0


def test_transicao_invalida(client, admin, criar):
    pid, pac, _ = _setup(criar)
    rid = _pedido(client, admin, pac, pid, 1)
    assert client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin).status_code == 409


def test_requisicao_cria_casa_automaticamente(client, admin, criar):
    # O paciente ganha a Casa (satélite) automaticamente; a requisição é criada normalmente.
    pid = criar.produto("Sem Casa Med")
    pac = client.post("/api/v1/pacientes", headers=admin, json={"pacNome": "Cria Casa Req"}).json()["pacId"]
    r = client.post("/api/v1/requisicoes", headers=admin,
                    json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 1}]})
    assert r.status_code == 201
    casas = client.get("/api/v1/locais", headers=admin, params={"tipo": "SATELITE"}).json()
    assert any(l["locPacienteId"] == pac for l in casas)


def test_baixa_por_administracao(client, admin, criar):
    pid, pac, casa = _setup(criar, qtd_central=10)
    rid = _pedido(client, admin, pac, pid, 6)
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin)  # Casa fica com 6
    r = client.post("/api/v1/requisicoes/administracao", headers=admin,
                    json={"paciente_id": pac, "produto_id": pid, "quantidade": 4})
    assert r.status_code == 201
    assert _saldo(client, admin, casa, pid) == 2

    hist = client.get(f"/api/v1/pacientes/{pac}/administracoes", headers=admin).json()
    assert len(hist) == 1 and hist[0]["quantidade"] == 4
