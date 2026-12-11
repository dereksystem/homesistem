"""Testes de autoatendimento (editar próprio nome e trocar senha)."""


def test_editar_proprio_nome(client, admin):
    r = client.put("/api/v1/me", headers=admin, json={"usuNome": "Admin Editado"})
    assert r.status_code == 200
    assert client.get("/api/v1/me", headers=admin).json()["usuNome"] == "Admin Editado"


def test_trocar_senha(client, admin):
    # Senha atual errada -> 400
    r = client.post("/api/v1/me/senha", headers=admin,
                    json={"senha_atual": "errada", "senha_nova": "nova123"})
    assert r.status_code == 400

    # Senha atual correta -> 204
    r = client.post("/api/v1/me/senha", headers=admin,
                    json={"senha_atual": "admin123", "senha_nova": "nova123"})
    assert r.status_code == 204

    # Login com a nova funciona; com a antiga, não.
    assert client.post("/api/v1/auth/login",
                       data={"username": "admin@homecare.local", "password": "nova123"}).status_code == 200
    assert client.post("/api/v1/auth/login",
                       data={"username": "admin@homecare.local", "password": "admin123"}).status_code == 401
