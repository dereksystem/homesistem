"""Prescrição (Receita estendida): descrição, multi-medicamento, janela 30d,
arquivar/desarquivar e criar solicitação (requisição)."""


def _url(pac):
    return f"/api/v1/pacientes/{pac}/receitas"


def test_prescricao_multi_medicamento_e_descricao(client, admin, criar):
    pac, _ = criar.paciente_com_casa("Pac Presc")
    p1 = criar.produto("Med A")
    p2 = criar.produto("Med B", ean="111")
    r = client.post(_url(pac), headers=admin, json={
        "permanente": False, "periodo_inicio": "2026-06-24", "periodo_fim": "2026-07-01",
        "descricao": "Tratamento X",
        "itens": [
            {"produto_id": p1, "dose": "500", "unidade_id": 1,
             "modo_administracao": "Via oral", "frequencia": "8 em 8 horas"},
            {"produto_id": p2, "dose": "1", "frequencia": "1x ao dia"},
        ],
    })
    assert r.status_code == 201
    body = r.json()
    assert body["recDescricao"] == "Tratamento X"
    assert body["recUsuarioId"] is not None      # quem lançou
    assert body["recCriadoEm"] is not None
    assert len(body["itens"]) == 2
    item_a = next(i for i in body["itens"] if i["rciProdutoId"] == p1)
    assert item_a["rciModoAdministracao"] == "Via oral" and item_a["rciUnidadeId"] == 1


def test_prescricao_janela_maxima_30_dias(client, admin, criar):
    pac, _ = criar.paciente_com_casa("Pac 30d")
    p1 = criar.produto("Med 30d")
    r = client.post(_url(pac), headers=admin, json={
        "permanente": False, "periodo_inicio": "2026-06-01", "periodo_fim": "2026-07-15",  # 44 dias
        "itens": [{"produto_id": p1}],
    })
    assert r.status_code == 400


def test_arquivar_e_desarquivar(client, admin, criar):
    pac, _ = criar.paciente_com_casa("Pac Arq")
    p1 = criar.produto("Med Arq")
    rid = client.post(_url(pac), headers=admin, json={
        "permanente": False, "periodo_inicio": "2026-06-24", "itens": [{"produto_id": p1}],
    }).json()["recId"]

    assert client.post(f"{_url(pac)}/{rid}/arquivar", headers=admin).status_code == 200
    ativas = client.get(_url(pac), headers=admin).json()
    arquivadas = client.get(_url(pac), headers=admin, params={"arquivadas": True}).json()
    assert all(x["recId"] != rid for x in ativas)
    assert any(x["recId"] == rid for x in arquivadas)

    assert client.post(f"{_url(pac)}/{rid}/desarquivar", headers=admin).status_code == 200
    assert any(x["recId"] == rid for x in client.get(_url(pac), headers=admin).json())


def test_solicitar_gera_requisicao(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac Sol")
    p1 = criar.produto("Med Sol")
    rec = client.post(_url(pac), headers=admin, json={
        "permanente": False, "periodo_inicio": "2026-06-24", "itens": [{"produto_id": p1}],
    }).json()
    r = client.post(f"{_url(pac)}/{rec['recId']}/solicitar", headers=admin,
                    json={"urgencia": "PADRAO", "itens": [{"produto_id": p1, "quantidade": 3}]})
    assert r.status_code == 200
    assert r.json()["status"] == "PEDIDO" and r.json()["itens"] == 1

    reqs = client.get("/api/v1/requisicoes", headers=admin, params={"paciente_id": pac}).json()
    assert len(reqs) == 1 and reqs[0]["reqStatus"] == "PEDIDO"


def test_solicitar_cria_casa_automaticamente(client, admin, criar):
    # A Casa satélite é criada automaticamente; solicitar gera a requisição normalmente.
    pac = client.post("/api/v1/pacientes", headers=admin, json={"pacNome": "Cria Casa Presc"}).json()["pacId"]
    p1 = criar.produto("Med SemCasa")
    rec = client.post(_url(pac), headers=admin, json={
        "permanente": False, "periodo_inicio": "2026-06-24", "itens": [{"produto_id": p1}],
    }).json()
    r = client.post(f"{_url(pac)}/{rec['recId']}/solicitar", headers=admin,
                    json={"urgencia": "PADRAO", "itens": [{"produto_id": p1, "quantidade": 1}]})
    assert r.status_code in (200, 201)
    casas = client.get("/api/v1/locais", headers=admin, params={"tipo": "SATELITE"}).json()
    assert any(l["locPacienteId"] == pac for l in casas)
