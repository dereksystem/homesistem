"""Testes de Receita e do estoque mínimo sugerido a partir dela."""


def _abastecer_casa(client, admin, criar, pac, pid, quantidade):
    """Coloca estoque na Casa via requisição (enviar + confirmar)."""
    lote = criar.lote(pid, "RCT-L1", "2027-06-01")
    criar.entrada(lote, quantidade)
    rid = client.post("/api/v1/requisicoes", headers=admin,
                      json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": quantidade}]}).json()["reqId"]
    client.post(f"/api/v1/requisicoes/{rid}/separar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/enviar", headers=admin)
    client.post(f"/api/v1/requisicoes/{rid}/confirmar", headers=admin)


def test_cadastrar_e_listar_receita(client, admin, criar):
    pid = criar.produto("Receitado")
    pac, _ = criar.paciente_com_casa("Ana")
    r = client.post(f"/api/v1/pacientes/{pac}/receitas", headers=admin, json={
        "observacao": "uso contínuo",
        "itens": [{"produto_id": pid, "dose": "1 cp", "frequencia": "8/8h", "consumo_diario": 3}],
    })
    assert r.status_code == 201
    recs = client.get(f"/api/v1/pacientes/{pac}/receitas", headers=admin).json()
    assert len(recs) == 1
    assert float(recs[0]["itens"][0]["rciConsumoDiario"]) == 3


def test_estoque_minimo_baseado_na_receita(client, admin, criar):
    pid = criar.produto("Med Crônico")
    pac, _ = criar.paciente_com_casa("Bia")
    client.post(f"/api/v1/pacientes/{pac}/receitas", headers=admin, json={
        "itens": [{"produto_id": pid, "consumo_diario": 3}],  # 3/dia x 7 dias = mínimo 21
    })

    # Casa vazia -> abaixo do mínimo, sugere repor 21.
    baixo = client.get(f"/api/v1/pacientes/{pac}/estoque-baixo", headers=admin).json()
    item = next(i for i in baixo if i["produtoId"] == pid)
    assert item["minimoSugerido"] == 21
    assert item["saldo"] == 0
    assert item["abaixo"] is True
    assert item["sugestaoRepor"] == 21

    # Abastece a Casa com 25 -> acima do mínimo.
    _abastecer_casa(client, admin, criar, pac, pid, 25)
    baixo2 = client.get(f"/api/v1/pacientes/{pac}/estoque-baixo", headers=admin).json()
    item2 = next(i for i in baixo2 if i["produtoId"] == pid)
    assert item2["saldo"] == 25
    assert item2["abaixo"] is False
    assert item2["sugestaoRepor"] == 0


def test_estoque_do_paciente(client, admin, criar):
    pid = criar.produto("Med Estoque")
    pac, _ = criar.paciente_com_casa("Dora")
    client.post(f"/api/v1/pacientes/{pac}/receitas", headers=admin,
                json={"itens": [{"produto_id": pid, "consumo_diario": 3}]})  # mínimo 21

    # Casa vazia: produto receitado aparece com total 0 e abaixo do mínimo.
    est = client.get(f"/api/v1/pacientes/{pac}/estoque", headers=admin).json()
    item = next(i for i in est["itens"] if i["produtoId"] == pid)
    assert item["total"] == 0 and item["abaixo"] is True

    # Após abastecer com 25, mostra saldo, lotes e sai do estado "abaixo".
    _abastecer_casa(client, admin, criar, pac, pid, 25)
    est2 = client.get(f"/api/v1/pacientes/{pac}/estoque", headers=admin).json()
    item2 = next(i for i in est2["itens"] if i["produtoId"] == pid)
    assert item2["total"] == 25
    assert item2["abaixo"] is False
    assert len(item2["lotes"]) >= 1
    assert "validade" in item2["lotes"][0]


def test_resumo_home(client, admin, criar):
    pid = criar.produto("Med Resumo")
    pac, _ = criar.paciente_com_casa("Caio")
    client.post(f"/api/v1/pacientes/{pac}/receitas", headers=admin,
                json={"itens": [{"produto_id": pid, "consumo_diario": 2}]})
    # Um pedido em aberto
    client.post("/api/v1/requisicoes", headers=admin,
                json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 5}]})

    resumo = client.get(f"/api/v1/pacientes/{pac}/resumo", headers=admin).json()
    assert resumo["paciente"]["pacId"] == pac
    assert len(resumo["pedidosAbertos"]) == 1
    assert any(i["produtoId"] == pid for i in resumo["estoqueBaixo"])
