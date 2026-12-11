"""Perdas de dosagem: registro com baixa FEFO no estoque da Casa do paciente."""


def _url(pac):
    return f"/api/v1/pacientes/{pac}/perdas"


def test_registrar_perda_baixa_estoque(client, admin, criar):
    pac, casa = criar.paciente_com_casa("Pac Perda")
    p1 = criar.produto("Med Perda")
    lote = criar.lote(p1, "LP1", "2027-01-01")
    criar.entrada(lote, 5, local_id=casa)  # 5 unidades na Casa

    r = client.post(_url(pac), headers=admin,
                    json={"produto_id": p1, "quantidade": 2, "motivo": "frasco quebrou"})
    assert r.status_code == 201
    assert float(r.json()["perQuantidade"]) == 2

    # Estoque da Casa caiu de 5 -> 3 (baixa FEFO).
    est = client.get(f"/api/v1/pacientes/{pac}/estoque", headers=admin).json()
    item = next(i for i in est["itens"] if i["produtoId"] == p1)
    assert item["total"] == 3

    lst = client.get(_url(pac), headers=admin).json()
    assert len(lst) == 1
    assert lst[0]["produtoNome"] == "Med Perda" and lst[0]["motivo"] == "frasco quebrou"
    assert lst[0]["usuario"] == "Administrador"


def test_perda_sem_estoque_falha(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac PerdaIns")
    p1 = criar.produto("Med PerdaIns")  # nenhum estoque na Casa
    r = client.post(_url(pac), headers=admin, json={"produto_id": p1, "quantidade": 1})
    assert r.status_code == 409


def test_perda_quantidade_invalida(client, admin, criar):
    pac, _casa = criar.paciente_com_casa("Pac PerdaZero")
    p1 = criar.produto("Med Zero")
    r = client.post(_url(pac), headers=admin, json={"produto_id": p1, "quantidade": 0})
    assert r.status_code == 400


def test_perdas_por_produto_lista_e_filtra(client, admin, criar):
    """Aba Perdas do produto: agrega perdas de todos os pacientes, com filtro por paciente."""
    p1 = criar.produto("Med PorProduto")
    pac_a, casa_a = criar.paciente_com_casa("Pac A PorProd")
    pac_b, casa_b = criar.paciente_com_casa("Pac B PorProd")
    criar.entrada(criar.lote(p1, "PP-A", "2027-01-01"), 5, local_id=casa_a)
    criar.entrada(criar.lote(p1, "PP-B", "2027-01-01"), 5, local_id=casa_b)

    client.post(_url(pac_a), headers=admin, json={"produto_id": p1, "quantidade": 2, "motivo": "queda"})
    client.post(_url(pac_b), headers=admin, json={"produto_id": p1, "quantidade": 3})

    data = client.get(f"/api/v1/produtos/{p1}/perdas", headers=admin).json()
    assert data["total"] == 2
    assert data["totalQuantidade"] == 5
    nomes = {i["pacienteNome"] for i in data["itens"]}
    assert nomes == {"Pac A PorProd", "Pac B PorProd"}
    assert all(i["usuario"] == "Administrador" for i in data["itens"])

    # Filtro por paciente reduz para 1 registro.
    so_b = client.get(f"/api/v1/produtos/{p1}/perdas", headers=admin,
                      params={"paciente_id": pac_b}).json()
    assert so_b["total"] == 1 and so_b["totalQuantidade"] == 3
    assert so_b["itens"][0]["pacienteNome"] == "Pac B PorProd"


def test_perdas_produto_inexistente_404(client, admin):
    assert client.get("/api/v1/produtos/999999/perdas", headers=admin).status_code == 404
