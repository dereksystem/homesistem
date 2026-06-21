"""Testes de Log de auditoria, Grupos de Acesso e Receita detalhada."""


def test_log_registra_acoes(client, admin, criar):
    # Uma ação de escrita
    criar.produto("Med Log")
    logs = client.get("/api/v1/logs", headers=admin).json()
    # Há registros (login do admin + criação de produto).
    assert len(logs) >= 1
    assert any(l["caminho"] == "/api/v1/produtos" and l["metodo"] == "POST" for l in logs)
    assert any(l["caminho"] == "/api/v1/auth/login" for l in logs)
    assert {"usuario", "metodo", "caminho", "status", "dataHora"} <= set(logs[0].keys())


def test_log_exige_administrador(client, admin):
    # Cria farmacêutico e tenta ler o log -> 403
    client.post("/api/v1/usuarios", headers=admin,
                json={"usuNome": "Farma", "usuEmail": "farma@homecare.local",
                      "usuPerfil": "FARMACEUTICO", "senha": "s"})
    tok = client.post("/api/v1/auth/login",
                      data={"username": "farma@homecare.local", "password": "s"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/api/v1/logs", headers=h).status_code == 403


def test_grupo_acesso_e_modulos_no_me(client, admin):
    # Cria grupo com módulos restritos
    grupo = client.post("/api/v1/grupos-acesso", headers=admin,
                        json={"graNome": "Estoquista", "modulos": ["painel", "estoque"]}).json()
    assert set(grupo["modulos"]) == {"painel", "estoque"}

    # Cria farmacêutico nesse grupo
    client.post("/api/v1/usuarios", headers=admin,
                json={"usuNome": "Est", "usuEmail": "est@homecare.local",
                      "usuPerfil": "FARMACEUTICO", "senha": "s", "usuGrupoId": grupo["graId"]})
    tok = client.post("/api/v1/auth/login",
                      data={"username": "est@homecare.local", "password": "s"}).json()["access_token"]
    me = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"}).json()
    assert set(me["modulos"]) == {"painel", "estoque"}


def test_admin_ve_todos_os_modulos(client, admin):
    me = client.get("/api/v1/me", headers=admin).json()
    assert "configuracoes" in me["modulos"] and "cadastro" in me["modulos"]


def test_receita_com_orientacoes(client, admin, criar):
    pid = criar.produto("Med Orient")
    pac, _ = criar.paciente_com_casa("Paciente Orient")
    client.post(f"/api/v1/pacientes/{pac}/receitas", headers=admin, json={
        "permanente": True,
        "itens": [{"produto_id": pid, "consumo_diario": 2,
                   "orientacoes": "Administrar após as refeições"}],
    })
    recs = client.get(f"/api/v1/pacientes/{pac}/receitas", headers=admin).json()
    assert recs[0]["itens"][0]["rciOrientacoes"] == "Administrar após as refeições"
