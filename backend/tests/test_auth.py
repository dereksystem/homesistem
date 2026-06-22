"""Testes de autenticação e RBAC."""


def test_login_ok(client):
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "admin@homecare.local", "password": "admin123"},
    )
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["perfil"] == "ADMINISTRADOR"
    assert corpo["ambiente"] == "ADMINISTRATIVO"
    assert corpo["access_token"]


def test_login_por_id(client, admin):
    # Login pelo ID do usuário (além do e-mail). E-mail segue válido para login/recuperação.
    uid = client.get("/api/v1/me", headers=admin).json()["usuId"]
    r = client.post("/api/v1/auth/login", data={"username": str(uid), "password": "admin123"})
    assert r.status_code == 200
    assert r.json()["perfil"] == "ADMINISTRADOR"
    # Nome NÃO é mais um identificador de login.
    assert client.post("/api/v1/auth/login",
                       data={"username": "Administrador", "password": "admin123"}).status_code == 401


def test_login_senha_errada(client):
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "admin@homecare.local", "password": "errada"},
    )
    assert r.status_code == 401


def test_me_exige_token(client):
    assert client.get("/api/v1/me").status_code == 401


def test_me_com_token(client, admin):
    r = client.get("/api/v1/me", headers=admin)
    assert r.status_code == 200
    assert r.json()["usuEmail"] == "admin@homecare.local"


def test_rbac_enfermeiro_nao_acessa_usuarios(client, admin):
    # Admin cria um enfermeiro
    client.post(
        "/api/v1/usuarios",
        headers=admin,
        json={
            "usuNome": "Ana",
            "usuEmail": "ana@homecare.local",
            "usuPerfil": "ENFERMEIRO",
            "senha": "senha123",
        },
    )
    # Enfermeiro loga e tenta listar usuários -> 403
    tok = client.post(
        "/api/v1/auth/login",
        data={"username": "ana@homecare.local", "password": "senha123"},
    ).json()
    assert tok["ambiente"] == "ENFERMEIRO"
    h = {"Authorization": f"Bearer {tok['access_token']}"}
    assert client.get("/api/v1/usuarios", headers=h).status_code == 403


def test_email_duplicado_conflito(client, admin):
    novo = {
        "usuNome": "Dup",
        "usuEmail": "dup@homecare.local",
        "usuPerfil": "FARMACEUTICO",
        "senha": "x",
    }
    assert client.post("/api/v1/usuarios", headers=admin, json=novo).status_code == 201
    assert client.post("/api/v1/usuarios", headers=admin, json=novo).status_code == 409
