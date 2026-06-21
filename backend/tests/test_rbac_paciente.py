"""Testes do RBAC por paciente (vínculo enfermeiro <-> paciente)."""


def _enfermeiro(client, admin, nome="Enf", email="enf@homecare.local"):
    client.post(
        "/api/v1/usuarios",
        headers=admin,
        json={"usuNome": nome, "usuEmail": email, "usuPerfil": "ENFERMEIRO", "senha": "s"},
    )
    tok = client.post(
        "/api/v1/auth/login", data={"username": email, "password": "s"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def test_enfermeiro_so_ve_e_atende_pacientes_vinculados(client, admin, criar):
    enf = _enfermeiro(client, admin)
    # usuario_id do enfermeiro recém-criado
    uid = next(u["usuId"] for u in client.get("/api/v1/usuarios", headers=admin).json()
               if u["usuEmail"] == "enf@homecare.local")

    pid = criar.produto("Med")
    lote = criar.lote(pid, "L", "2027-06-01")
    criar.entrada(lote, 20)
    pac_a, _ = criar.paciente_com_casa("Paciente A")
    pac_b, _ = criar.paciente_com_casa("Paciente B")

    # Vincula o enfermeiro apenas ao paciente A.
    r = client.post(f"/api/v1/pacientes/{pac_a}/tecnicos", headers=admin, json={"usuario_id": uid})
    assert r.status_code == 201

    # Enfermeiro só enxerga o paciente A.
    vistos = {p["pacId"] for p in client.get("/api/v1/pacientes", headers=enf).json()}
    assert vistos == {pac_a}

    # Pode requisitar para A...
    ok = client.post(
        "/api/v1/requisicoes",
        headers=enf,
        json={"paciente_id": pac_a, "itens": [{"produto_id": pid, "quantidade": 2}]},
    )
    assert ok.status_code == 201
    # ...mas não para B (não vinculado) -> 403.
    proibido = client.post(
        "/api/v1/requisicoes",
        headers=enf,
        json={"paciente_id": pac_b, "itens": [{"produto_id": pid, "quantidade": 2}]},
    )
    assert proibido.status_code == 403


def test_vincular_exige_perfil_enfermeiro(client, admin, criar):
    pac, _ = criar.paciente_com_casa("Paciente C")
    # Tentar vincular o próprio admin (perfil ADMINISTRADOR) -> 400.
    admin_id = client.get("/api/v1/me", headers=admin).json()["usuId"]
    r = client.post(f"/api/v1/pacientes/{pac}/tecnicos", headers=admin, json={"usuario_id": admin_id})
    assert r.status_code == 400


def test_admin_acessa_qualquer_paciente(client, admin, criar):
    pid = criar.produto("Med2")
    lote = criar.lote(pid, "L2", "2027-06-01")
    criar.entrada(lote, 10)
    pac, _ = criar.paciente_com_casa("Paciente D")
    # Admin não precisa de vínculo.
    r = client.post(
        "/api/v1/requisicoes",
        headers=admin,
        json={"paciente_id": pac, "itens": [{"produto_id": pid, "quantidade": 1}]},
    )
    assert r.status_code == 201
