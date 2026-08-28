"""Kits periódicos do paciente: CRUD, geração manual e processamento dos vencidos."""

from datetime import date, timedelta


def test_kit_crud_e_gerar(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac Kit")
    p1 = criar.produto("Med Kit")

    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": pac, "nome": "Kit semanal", "intervalo_dias": 7,
        "itens": [{"produto_id": p1, "quantidade": 5}],
    }).json()
    assert kit["kitNome"] == "Kit semanal"
    assert kit["kitIntervaloDias"] == 7 and len(kit["itens"]) == 1
    assert kit["itens"][0]["produtoNome"] == "Med Kit"

    # Lista por paciente.
    lst = client.get("/api/v1/kits", headers=admin, params={"paciente_id": pac}).json()
    assert len(lst) == 1 and lst[0]["kitId"] == kit["kitId"]

    # Gera agora -> cria uma requisição PEDIDO com o item do kit.
    r = client.post(f"/api/v1/kits/{kit['kitId']}/gerar", headers=admin)
    assert r.status_code == 200
    req = client.get(f"/api/v1/requisicoes/{r.json()['reqId']}", headers=admin).json()
    assert req["reqStatus"] == "PEDIDO" and req["reqPacienteId"] == pac
    assert len(req["itens"]) == 1 and float(req["itens"][0]["rqiQtdeSolicitada"]) == 5

    # Reagendou a próxima data para hoje + intervalo.
    depois = client.get(f"/api/v1/kits/{kit['kitId']}", headers=admin).json()
    assert depois["kitProximaData"] == (date.today() + timedelta(days=7)).isoformat()
    assert depois["kitUltimaGeracao"] == date.today().isoformat()


def test_processar_kits_vencidos(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac KitVenc")
    p1 = criar.produto("Med KitVenc")
    ontem = (date.today() - timedelta(days=1)).isoformat()

    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": pac, "nome": "Kit mensal", "intervalo_dias": 30,
        "data_inicio": ontem, "itens": [{"produto_id": p1, "quantidade": 2}],
    }).json()

    res = client.post("/api/v1/kits/processar", headers=admin).json()
    assert res["processados"] >= 1

    # Gerou requisição para o paciente.
    reqs = client.get("/api/v1/requisicoes", headers=admin).json()
    assert any(x["reqPacienteId"] == pac for x in reqs)

    # A próxima data agora está no futuro (não acumula atrasos).
    depois = client.get(f"/api/v1/kits/{kit['kitId']}", headers=admin).json()
    assert depois["kitProximaData"] > date.today().isoformat()


def test_requisicao_do_kit_grava_cobertura(client, admin, criar):
    """A requisição gerada por um kit guarda o intervalo do kit como cobertura."""
    from core.database import SessionLocal
    from models.requisicao import Requisicao

    paciente, _casa = criar.paciente_com_casa("Paciente Kit Cobertura")
    produto = criar.produto(nome="Metformina 850mg")
    # KitCreate usa snake_case (paciente_id/nome/intervalo_dias); a resposta é KitOut em camelCase.
    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": paciente, "nome": "Kit mensal", "intervalo_dias": 30,
        "itens": [{"produto_id": produto, "quantidade": 30}],
    }).json()["kitId"]

    r = client.post(f"/api/v1/kits/{kit}/gerar", headers=admin)
    assert r.status_code in (200, 201)

    s = SessionLocal()
    req = s.query(Requisicao).filter(Requisicao.reqPacienteId == paciente).one()
    assert req.reqCoberturaDias == 30
    s.close()


def test_kit_separacao_com_lote_curto_gera_alerta_e_despacha(client, admin, criar):
    """Kit de 30 dias, só lote de 10 dias: separa mesmo assim e alerta ENVIO_VALIDADE_CURTA.

    Cobre ponta a ponta o que test_requisicao_do_kit_grava_cobertura não cobre: que
    `separar` de fato lê `reqCoberturaDias`, monta `validade_minima` e reage ao
    `validade_curta` de `saida_fefo` — e que o item é despachado mesmo sem cobertura
    (nunca recusar havendo estoque válido).
    """
    paciente, _casa = criar.paciente_com_casa("Paciente Validade Curta")
    produto = criar.produto(nome="Insulina Validade Curta")
    validade_curta = (date.today() + timedelta(days=10)).isoformat()  # < intervalo do kit (30)
    lote = criar.lote(produto, "LC1", validade_curta)
    criar.entrada(lote, 30)

    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": paciente, "nome": "Kit mensal curto", "intervalo_dias": 30,
        "itens": [{"produto_id": produto, "quantidade": 30}],
    }).json()["kitId"]
    req_id = client.post(f"/api/v1/kits/{kit}/gerar", headers=admin).json()["reqId"]

    sep = client.post(f"/api/v1/requisicoes/{req_id}/separar", headers=admin).json()

    # Enviou mesmo assim: só havia lote de validade curta, e recusar seria pior.
    assert float(sep["itens"][0]["rqiQtdeEnviada"]) == 30

    alertas = client.get("/api/v1/alertas", headers=admin).json()
    assert any(
        a["aleTipo"] == "ENVIO_VALIDADE_CURTA" and a["aleRequisicaoId"] == req_id
        for a in alertas
    )


def test_kit_separacao_com_lote_longo_nao_gera_alerta(client, admin, criar):
    """Kit de 30 dias com lote de 60 dias: cobre o período e não gera alerta de validade curta."""
    paciente, _casa = criar.paciente_com_casa("Paciente Validade Longa")
    produto = criar.produto(nome="Insulina Validade Longa")
    validade_longa = (date.today() + timedelta(days=60)).isoformat()  # > intervalo do kit (30)
    lote = criar.lote(produto, "LL1", validade_longa)
    criar.entrada(lote, 30)

    kit = client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": paciente, "nome": "Kit mensal longo", "intervalo_dias": 30,
        "itens": [{"produto_id": produto, "quantidade": 30}],
    }).json()["kitId"]
    req_id = client.post(f"/api/v1/kits/{kit}/gerar", headers=admin).json()["reqId"]

    client.post(f"/api/v1/requisicoes/{req_id}/separar", headers=admin)

    alertas = client.get("/api/v1/alertas", headers=admin).json()
    assert not any(
        a["aleTipo"] == "ENVIO_VALIDADE_CURTA" and a["aleRequisicaoId"] == req_id
        for a in alertas
    )


def test_kit_inativo_nao_processa(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac KitOff")
    p1 = criar.produto("Med KitOff")
    ontem = (date.today() - timedelta(days=1)).isoformat()

    client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": pac, "nome": "Kit desligado", "intervalo_dias": 7, "ativo": False,
        "data_inicio": ontem, "itens": [{"produto_id": p1, "quantidade": 1}],
    })
    client.post("/api/v1/kits/processar", headers=admin)
    reqs = client.get("/api/v1/requisicoes", headers=admin).json()
    assert not any(x["reqPacienteId"] == pac for x in reqs)


def test_agendador_preserva_kits_quando_a_varredura_falha(client, admin, criar):
    """Varredura quebrada não pode descartar as requisições de kit do ciclo.

    Estado realista e permanente: a Quarentena inativa (ou ausente do banco).
    `local_quarentena` levanta erro, a varredura propaga e, numa transação só, o
    ROLLBACK levaria junto os kits — parando a geração em silêncio para sempre.
    """
    import main
    from core.database import SessionLocal
    from models.local import Local
    from models.requisicao import Requisicao
    from services import estoque_service

    pac, _casa = criar.paciente_com_casa("Pac Kit Varredura")
    produto = criar.produto("Med Kit Varredura")
    ontem = (date.today() - timedelta(days=1)).isoformat()

    # Vencido com saldo na central: dá o que varrer.
    vencido = criar.lote(produto, "L-VARREDURA", ontem)
    criar.entrada(vencido, 30, local_id=1)

    client.post("/api/v1/kits", headers=admin, json={
        "paciente_id": pac, "nome": "Kit do ciclo", "intervalo_dias": 30,
        "data_inicio": ontem, "itens": [{"produto_id": produto, "quantidade": 2}],
    })

    s = SessionLocal()
    quarentena = estoque_service.local_quarentena(s)
    quarentena_id = quarentena.locId
    quarentena.locAtivo = False           # sabota direto no banco (o router recusa)
    s.commit()
    s.close()

    try:
        gerados = main._processar_kits_uma_vez()
        assert gerados >= 1, "o kit do ciclo tinha de ser gerado mesmo com a varredura quebrada"

        s = SessionLocal()
        try:
            reqs = s.query(Requisicao).filter(Requisicao.reqPacienteId == pac).count()
            assert reqs == 1, "a requisição do kit foi descartada junto com a varredura"
            # A varredura falhou: o vencido continua onde estava.
            assert len(estoque_service.lotes_vencidos_no_local(s, 1)) == 1
        finally:
            s.close()
    finally:
        s = SessionLocal()
        s.query(Local).filter(Local.locId == quarentena_id).update({"locAtivo": True})
        s.commit()
        s.close()
