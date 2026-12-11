"""Escala de plantão do enfermeiro: geração por regime, edição, substituição e exclusão."""


def _pac_enf(criar, email="ana.esc@homecare.local"):
    """Paciente (com Casa) + um enfermeiro vinculado."""
    pac, _ = criar.paciente_com_casa("Pac Escala")
    enf = criar.enfermeiro("Ana Enf", email)
    criar.vincular(pac, enf)
    return pac, enf


def _url(pac):
    return f"/api/v1/pacientes/{pac}/escalas"


def test_gerar_escala_por_regime(client, admin, criar):
    pac, enf = _pac_enf(criar)
    datas = ["2026-07-06", "2026-07-08", "2026-07-10"]
    r = client.post(_url(pac), headers=admin, json={
        "usuario_id": enf, "tipo": "12x36",
        "hora_entrada": "19:00", "hora_saida": "07:00",
        "datas": datas, "limpar_periodo": True,
    })
    assert r.status_code == 201
    corpo = r.json()
    assert len(corpo) == 3
    assert all(e["escTipo"] == "12x36" and e["escHoraSaida"] == "07:00" for e in corpo)

    lst = client.get(_url(pac), headers=admin,
                     params={"usuario_id": enf, "inicio": "2026-07-01", "fim": "2026-07-31"}).json()
    assert len(lst) == 3


def test_gerar_exige_enfermeiro_vinculado(client, admin, criar):
    pac, _ = criar.paciente_com_casa("Pac SemVinc")
    enf = criar.enfermeiro("Sem Vinculo", "semvinc@homecare.local")  # não vinculado
    r = client.post(_url(pac), headers=admin,
                    json={"usuario_id": enf, "tipo": "12x36", "datas": ["2026-07-06"]})
    assert r.status_code == 400


def test_editar_plantao_e_em_lote(client, admin, criar):
    pac, enf = _pac_enf(criar)
    gerados = client.post(_url(pac), headers=admin, json={
        "usuario_id": enf, "tipo": "12x36", "hora_entrada": "07:00", "hora_saida": "19:00",
        "datas": ["2026-07-06", "2026-07-08"], "limpar_periodo": True,
    }).json()
    esc_id = gerados[0]["escId"]

    # Editar um plantão (horário + regime).
    e = client.patch(f"{_url(pac)}/{esc_id}", headers=admin,
                     json={"hora_entrada": "19:00", "hora_saida": "07:00", "tipo": "24x48"})
    assert e.status_code == 200
    assert e.json()["escHoraSaida"] == "07:00" and e.json()["escTipo"] == "24x48"

    # Editar TODOS os plantões do enfermeiro no período.
    lote = client.post(f"{_url(pac)}/editar-lote", headers=admin, json={
        "usuario_id": enf, "hora_entrada": "08:00", "hora_saida": "20:00",
        "inicio": "2026-07-01", "fim": "2026-07-31",
    })
    assert lote.status_code == 200 and lote.json()["atualizados"] == 2
    lst = client.get(_url(pac), headers=admin, params={"usuario_id": enf}).json()
    assert all(x["escHoraEntrada"] == "08:00" and x["escHoraSaida"] == "20:00" for x in lst)


def test_substituir_enfermeiro_do_plantao(client, admin, criar):
    pac, enf_a = _pac_enf(criar)
    enf_b = criar.enfermeiro("Bia Enf", "bia.esc@homecare.local")
    criar.vincular(pac, enf_b)
    esc = client.post(_url(pac), headers=admin, json={
        "usuario_id": enf_a, "tipo": "12x36", "hora_entrada": "07:00", "hora_saida": "19:00",
        "datas": ["2026-07-06"],
    }).json()[0]

    r = client.post(f"{_url(pac)}/{esc['escId']}/substituir", headers=admin,
                    json={"novo_usuario_id": enf_b, "motivo": "atestado"})
    assert r.status_code == 200
    body = r.json()
    assert body["escUsuarioId"] == enf_b
    assert body["escSubDeUsuarioId"] == enf_a
    assert body["escSubMotivo"] == "atestado"


def test_substituir_conflito_mesmo_dia(client, admin, criar):
    pac, enf_a = _pac_enf(criar)
    enf_b = criar.enfermeiro("Bia2", "bia2@homecare.local")
    criar.vincular(pac, enf_b)
    a = client.post(_url(pac), headers=admin,
                    json={"usuario_id": enf_a, "datas": ["2026-07-06"]}).json()[0]
    client.post(_url(pac), headers=admin,
                json={"usuario_id": enf_b, "datas": ["2026-07-06"]})  # B já tem plantão no dia
    r = client.post(f"{_url(pac)}/{a['escId']}/substituir", headers=admin,
                    json={"novo_usuario_id": enf_b})
    assert r.status_code == 409


def test_excluir_plantao_com_motivo(client, admin, criar):
    pac, enf = _pac_enf(criar)
    esc = client.post(_url(pac), headers=admin, json={
        "usuario_id": enf, "tipo": "12x36", "hora_entrada": "07:00", "hora_saida": "19:00",
        "datas": ["2026-07-06"],
    }).json()[0]

    r = client.post(f"{_url(pac)}/{esc['escId']}/excluir", headers=admin,
                    json={"motivo": "erro de lancamento"})
    assert r.status_code == 204

    assert client.get(_url(pac), headers=admin, params={"usuario_id": enf}).json() == []

    exc = client.get(f"{_url(pac)}/exclusoes", headers=admin).json()
    assert len(exc) == 1
    assert exc[0]["exclMotivo"] == "erro de lancamento" and exc[0]["exclUsuarioId"] == enf
