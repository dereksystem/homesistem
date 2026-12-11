"""Testes do motor de estoque e FEFO."""

import threading
import time

import pytest

from core.database import SessionLocal
from models.enums import TipoMovimentacao
from models.estoque import EstoqueSaldo
from services import estoque_service
from services.estoque_service import EstoqueError


def test_fefo_consome_validade_mais_proxima(client, admin, criar):
    from datetime import date, timedelta

    pid = criar.produto("FEFO Med")
    cedo = criar.lote(pid, "CEDO", str(date.today() + timedelta(days=30)))
    tarde = criar.lote(pid, "TARDE", str(date.today() + timedelta(days=365)))
    criar.entrada(cedo, 10)
    criar.entrada(tarde, 10)

    # Saída FEFO de 15: esvazia o lote que vence cedo e tira 5 do outro.
    r = client.post(
        "/api/v1/estoque/saida-fefo",
        headers=admin,
        json={"produto_id": pid, "local_origem_id": 1, "quantidade": 15},
    )
    assert r.status_code == 201
    movs = r.json()
    assert len(movs) == 2
    assert movs[0]["movLoteId"] == cedo and float(movs[0]["movQuantidade"]) == 10
    assert movs[1]["movLoteId"] == tarde and float(movs[1]["movQuantidade"]) == 5

    saldo = {s["loteNumero"]: s["quantidade"] for s in client.get("/api/v1/estoque/saldo/1", headers=admin).json()}
    assert "CEDO" not in saldo  # zerado
    assert saldo["TARDE"] == 5


def test_saldo_insuficiente_409(client, admin, criar):
    pid = criar.produto("Pouco")
    lote = criar.lote(pid, "L1", "2027-01-01")
    criar.entrada(lote, 3)
    r = client.post(
        "/api/v1/estoque/saida-fefo",
        headers=admin,
        json={"produto_id": pid, "local_origem_id": 1, "quantidade": 10},
    )
    assert r.status_code == 409


def test_fefo_ignora_lote_vencido(client, admin, criar):
    """Havendo lote válido, o vencido nunca é consumido — mesmo vencendo antes."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Dipirona 500mg")
    vencido = criar.lote(produto, "L-VENCIDO", str(date.today() - timedelta(days=60)))
    valido = criar.lote(produto, "L-VALIDO", str(date.today() + timedelta(days=365)))
    criar.entrada(vencido, 100)
    criar.entrada(valido, 100)

    r = client.post("/api/v1/estoque/saida-fefo", headers=admin,
                    json={"produto_id": produto, "local_origem_id": 1, "quantidade": 10})
    assert r.status_code == 201
    lotes_usados = {m["movLoteId"] for m in r.json()}
    assert lotes_usados == {valido}, "o FEFO consumiu o lote vencido"


def test_fefo_recusa_quando_so_ha_lote_vencido(client, admin, criar):
    """Só com lote vencido em estoque, a saída é recusada — nunca dispensa vencido."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Amoxicilina 500mg")
    vencido = criar.lote(produto, "L-V", str(date.today() - timedelta(days=1)))
    criar.entrada(vencido, 50)

    r = client.post("/api/v1/estoque/saida-fefo", headers=admin,
                    json={"produto_id": produto, "local_origem_id": 1, "quantidade": 1})
    assert r.status_code == 409


def test_alerta_validade(client, admin, criar):
    pid = criar.produto("Vencendo")
    lote = criar.lote(pid, "V1", "2026-07-05")  # ~15 dias (hoje 2026-06-20)
    criar.entrada(lote, 5)
    alertas = client.get("/api/v1/estoque/alertas-validade?dias=30", headers=admin).json()
    assert any(a["loteNumero"] == "V1" for a in alertas)


def test_transferencia_por_lote(client, admin, criar):
    pid = criar.produto("Transf")
    lote = criar.lote(pid, "T1", "2027-01-01")
    criar.entrada(lote, 10)
    _, casa = criar.paciente_com_casa("Joao")
    r = client.post(
        "/api/v1/estoque/transferencia",
        headers=admin,
        json={"lote_id": lote, "local_origem_id": 1, "local_destino_id": casa, "quantidade": 4},
    )
    assert r.status_code == 201
    saldo_casa = {s["loteNumero"]: s["quantidade"] for s in client.get(f"/api/v1/estoque/saldo/{casa}", headers=admin).json()}
    assert saldo_casa["T1"] == 4


def test_movimentacoes_do_produto_lista_e_filtra(client, admin, criar):
    """Aba Movimentação do produto: entrada, transferência e perda no extrato, com filtro por tipo."""
    pid = criar.produto("Med Mov")
    lote = criar.lote(pid, "MV1", "2027-01-01")
    criar.entrada(lote, 10)  # ENTRADA na Central
    pac, casa = criar.paciente_com_casa("Pac Mov")
    client.post(
        "/api/v1/estoque/transferencia",
        headers=admin,
        json={"lote_id": lote, "local_origem_id": 1, "local_destino_id": casa, "quantidade": 6},
    )  # TRANSFERENCIA Central -> Casa
    client.post(f"/api/v1/pacientes/{pac}/perdas", headers=admin,
                json={"produto_id": pid, "quantidade": 2, "motivo": "queda"})  # PERDA na Casa

    data = client.get(f"/api/v1/produtos/{pid}/movimentacoes", headers=admin).json()
    assert data["total"] == 3
    assert data["porTipo"] == {"ENTRADA": 1, "TRANSFERENCIA": 1, "PERDA": 1}
    assert all(m["loteNumero"] == "MV1" and m["usuario"] == "Administrador" for m in data["itens"])

    # Filtro por tipo: só a transferência, com destino = Casa do paciente.
    so_transf = client.get(f"/api/v1/produtos/{pid}/movimentacoes", headers=admin,
                           params={"tipo": "TRANSFERENCIA"}).json()
    assert so_transf["total"] == 1
    assert so_transf["itens"][0]["destino"] == "Casa Pac Mov"


def test_movimentacoes_produto_inexistente_404(client, admin):
    assert client.get("/api/v1/produtos/999999/movimentacoes", headers=admin).status_code == 404


def test_local_de_quarentena_existe_no_seed(client, admin):
    """O schema deve semear um único Local global de quarentena."""
    locais = client.get("/api/v1/locais", headers=admin, params={"tipo": "BLOQUEIO"}).json()
    assert len(locais) == 1
    assert locais[0]["locNome"] == "Quarentena"
    assert locais[0]["locPacienteId"] is None


def test_nao_cria_segunda_quarentena(client, admin):
    """Um segundo BLOQUEIO ativo tornaria arbitrário o destino dos vencidos."""
    r = client.post("/api/v1/locais", headers=admin,
                    json={"locNome": "Quarentena 2", "locTipo": "BLOQUEIO"})
    assert r.status_code == 409, r.text
    assert "quarentena" in r.json()["detail"].lower()
    locais = client.get("/api/v1/locais", headers=admin, params={"tipo": "BLOQUEIO"}).json()
    assert len(locais) == 1, "a quarentena tem de continuar única"


def test_quarentena_com_paciente_e_422_nao_500(client, admin):
    """BLOQUEIO com paciente é incoerente: recusa no Pydantic, não no CHECK do banco."""
    r = client.post("/api/v1/locais", headers=admin,
                    json={"locNome": "Quarentena do Zé", "locTipo": "BLOQUEIO",
                          "locPacienteId": 1})
    assert r.status_code == 422, r.text


def test_nao_desativa_a_quarentena(client, admin):
    """Desativar a quarentena travaria a varredura e, com ela, a geração de kits."""
    quarentena = client.get("/api/v1/locais", headers=admin,
                            params={"tipo": "BLOQUEIO"}).json()[0]["locId"]

    r = client.delete(f"/api/v1/locais/{quarentena}", headers=admin)
    assert r.status_code == 409, r.text

    # O PUT é o mesmo buraco por outra porta.
    r = client.put(f"/api/v1/locais/{quarentena}", headers=admin, json={"locAtivo": False})
    assert r.status_code == 409, r.text

    assert client.get(f"/api/v1/locais/{quarentena}", headers=admin).json()["locAtivo"] is True


def test_baixas_concorrentes_nao_perdem_quantidade(client, admin, criar):
    """Duas baixas de 8 sobre saldo 10: uma passa, a outra é recusada."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Morfina 10mg")
    lote = criar.lote(produto, "L1", str(date.today() + timedelta(days=365)))
    criar.entrada(lote, 10)

    lock_adquirido = threading.Event()
    recusas = []

    def primeiro():
        s = SessionLocal()
        try:
            estoque_service.saida_fefo(
                s, produto_id=produto, local_origem_id=1, quantidade=8,
                usuario_id=1, tipo=TipoMovimentacao.BAIXA,
            )
            lock_adquirido.set()   # já travou as linhas; ainda não commitou
            time.sleep(0.3)        # segura o lock enquanto o segundo tenta
            s.commit()
        finally:
            s.close()

    def segundo():
        lock_adquirido.wait(timeout=5)
        s = SessionLocal()
        try:
            estoque_service.saida_fefo(   # bloqueia no lock; ao liberar, vê saldo 2
                s, produto_id=produto, local_origem_id=1, quantidade=8,
                usuario_id=1, tipo=TipoMovimentacao.BAIXA,
            )
            s.commit()
        except EstoqueError as e:
            recusas.append(str(e))
            s.rollback()
        finally:
            s.close()

    threads = [threading.Thread(target=primeiro), threading.Thread(target=segundo)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=15)
    for t in threads:
        assert not t.is_alive(), "thread travou — possível deadlock"

    assert len(recusas) == 1, f"a segunda baixa deveria ser recusada, veio: {recusas}"

    s = SessionLocal()
    saldo = s.query(EstoqueSaldo).filter(EstoqueSaldo.estLocalId == 1).first()
    assert float(saldo.estQuantidade) == 2.0
    s.close()


def test_fefo_prefere_lote_que_cobre_o_periodo(client, admin, criar):
    """Com cobertura exigida, escolhe o lote que dura o suficiente, não o que vence antes."""
    from datetime import date, timedelta
    from decimal import Decimal

    from core.database import SessionLocal
    from models.enums import TipoMovimentacao
    from services import estoque_service

    produto = criar.produto(nome="Losartana 50mg")
    curto = criar.lote(produto, "L-CURTO", str(date.today() + timedelta(days=10)))
    longo = criar.lote(produto, "L-LONGO", str(date.today() + timedelta(days=60)))
    criar.entrada(curto, 100)
    criar.entrada(longo, 100)

    s = SessionLocal()
    resultado = estoque_service.saida_fefo(
        s, produto_id=produto, local_origem_id=1, quantidade=10, usuario_id=1,
        tipo=TipoMovimentacao.SAIDA,
        validade_minima=date.today() + timedelta(days=30),
    )
    s.commit()
    assert {m.movLoteId for m in resultado.movimentacoes} == {longo}
    assert resultado.validade_curta is False
    s.close()


def test_fefo_usa_lote_curto_e_sinaliza(client, admin, criar):
    """Sem lote que cubra, despacha o disponível e marca validade curta."""
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.enums import TipoMovimentacao
    from services import estoque_service

    produto = criar.produto(nome="Enalapril 10mg")
    curto = criar.lote(produto, "L-CURTO", str(date.today() + timedelta(days=10)))
    criar.entrada(curto, 100)

    s = SessionLocal()
    resultado = estoque_service.saida_fefo(
        s, produto_id=produto, local_origem_id=1, quantidade=10, usuario_id=1,
        tipo=TipoMovimentacao.SAIDA,
        validade_minima=date.today() + timedelta(days=30),
    )
    s.commit()
    assert {m.movLoteId for m in resultado.movimentacoes} == {curto}
    assert resultado.validade_curta is True
    s.close()


def test_bloqueio_move_vencido_para_quarentena(client, admin, criar):
    """Confirmar o bloqueio tira o saldo da origem e registra movimentação BLOQUEIO."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Captopril 25mg")
    vencido = criar.lote(produto, "L-V", str(date.today() - timedelta(days=5)))
    criar.entrada(vencido, 40)

    vencidos = client.get("/api/v1/estoque/vencidos", headers=admin,
                          params={"local_id": 1}).json()
    assert len(vencidos) == 1
    assert vencidos[0]["loteId"] == vencido

    r = client.post("/api/v1/estoque/quarentena", headers=admin, json={
        "local_origem_id": 1,
        "itens": [{"lote_id": vencido, "quantidade": 40}],
        "obs": "Retirado da prateleira",
    })
    assert r.status_code == 201
    assert r.json()[0]["movTipo"] == "BLOQUEIO"

    assert client.get("/api/v1/estoque/vencidos", headers=admin,
                      params={"local_id": 1}).json() == []


def test_bloqueio_recusa_lote_ainda_valido(client, admin, criar):
    """Só lote vencido pode ir para quarentena."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Sinvastatina 20mg")
    valido = criar.lote(produto, "L-OK", str(date.today() + timedelta(days=90)))
    criar.entrada(valido, 10)

    r = client.post("/api/v1/estoque/quarentena", headers=admin, json={
        "local_origem_id": 1, "itens": [{"lote_id": valido, "quantidade": 10}],
    })
    assert r.status_code == 409


# --------------------------------------------------------------------------- #
# Quarentena escopada à Casa do paciente (rotas do enfermeiro)
# --------------------------------------------------------------------------- #
def _token_enfermeiro(client, email, senha="123456"):
    """Loga com um enfermeiro já criado por `criar.enfermeiro(...)` e devolve os headers."""
    r = client.post("/api/v1/auth/login", data={"username": email, "password": senha})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_quarentena_por_local_recusa_enfermeiro(client, admin, criar):
    """POST /estoque/quarentena é rota de farmácia (local_origem_id arbitrário no corpo,
    nunca conferido contra o chamador) — só ADMINISTRADOR/FARMACEUTICO podem chamá-la."""
    email = "enf.farmacia.quarentena@homecare.local"
    criar.enfermeiro("Enf Farmacia Quarentena", email)
    tok = _token_enfermeiro(client, email)

    r = client.post("/api/v1/estoque/quarentena", headers=tok, json={
        "local_origem_id": 1, "itens": [{"lote_id": 1, "quantidade": 1}],
    })
    assert r.status_code == 403


def test_retirar_vencidos_403_paciente_nao_vinculado(client, admin, criar):
    """Enfermeiro vinculado só ao paciente A não pode retirar vencidos da Casa do paciente B."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Ranitidina 150mg")
    lote = criar.lote(produto, "L-RB", str(date.today() - timedelta(days=3)))
    criar.entrada(lote, 20)  # entra vencido na Central (rota de lote não checa validade)

    pac_a, _ = criar.paciente_com_casa("Paciente A Quarentena")
    pac_b, casa_b = criar.paciente_com_casa("Paciente B Quarentena")
    client.post(
        "/api/v1/estoque/transferencia", headers=admin,
        json={"lote_id": lote, "local_origem_id": 1, "local_destino_id": casa_b, "quantidade": 20},
    )  # vencido chega na Casa de B

    email = "enf.rbac.quarentena@homecare.local"
    enf_id = criar.enfermeiro("Enf RBAC Quarentena", email)
    criar.vincular(pac_a, enf_id)  # vinculado só a A
    tok = _token_enfermeiro(client, email)

    r = client.post(f"/api/v1/pacientes/{pac_b}/vencidos/retirar", headers=tok,
                    json={"itens": [{"lote_id": lote, "quantidade": 20}]})
    assert r.status_code == 403


def test_retirar_vencidos_409_sem_saldo_na_casa(client, admin, criar):
    """Lote vencido sem saldo na Casa do paciente é recusado (409)."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Furosemida 40mg")
    lote = criar.lote(produto, "L-FS", str(date.today() - timedelta(days=2)))
    # Sem entrada/transferência: a Casa não tem saldo deste lote.

    pac, _ = criar.paciente_com_casa("Paciente Sem Saldo")
    email = "enf.semsaldo.quarentena@homecare.local"
    enf_id = criar.enfermeiro("Enf Sem Saldo", email)
    criar.vincular(pac, enf_id)
    tok = _token_enfermeiro(client, email)

    r = client.post(f"/api/v1/pacientes/{pac}/vencidos/retirar", headers=tok,
                    json={"itens": [{"lote_id": lote, "quantidade": 5}]})
    assert r.status_code == 409


def test_retirar_vencidos_move_casa_para_quarentena(client, admin, criar):
    """Caminho feliz: enfermeiro vinculado confirma a retirada — saldo sai da Casa e nasce BLOQUEIO."""
    from datetime import date, timedelta

    produto = criar.produto(nome="Metformina 850mg")
    lote = criar.lote(produto, "L-MF", str(date.today() - timedelta(days=10)))
    criar.entrada(lote, 30)  # Central

    pac, casa = criar.paciente_com_casa("Paciente Metformina")
    client.post(
        "/api/v1/estoque/transferencia", headers=admin,
        json={"lote_id": lote, "local_origem_id": 1, "local_destino_id": casa, "quantidade": 30},
    )  # vencido chega na Casa

    email = "enf.metformina.quarentena@homecare.local"
    enf_id = criar.enfermeiro("Enf Metformina", email)
    criar.vincular(pac, enf_id)
    tok = _token_enfermeiro(client, email)

    antes = client.get(f"/api/v1/pacientes/{pac}/vencidos", headers=tok).json()
    assert antes["itens"][0]["loteId"] == lote

    r = client.post(f"/api/v1/pacientes/{pac}/vencidos/retirar", headers=tok,
                    json={"itens": [{"lote_id": lote, "quantidade": 30}]})
    assert r.status_code == 200
    assert r.json() == {"retirados": 1}

    depois = client.get(f"/api/v1/pacientes/{pac}/vencidos", headers=tok).json()
    assert depois["itens"] == []

    # A rastreabilidade exigida pela spec: a movimentação BLOQUEIO aparece sozinha
    # na aba Movimentação do produto, sem código de relatório novo.
    mov = client.get(f"/api/v1/produtos/{produto}/movimentacoes", headers=admin,
                     params={"tipo": "BLOQUEIO"}).json()
    assert mov["total"] == 1
    assert mov["itens"][0]["destino"] == "Quarentena"
    assert mov["itens"][0]["quantidade"] == 30


def test_varredura_bloqueia_central_mas_nao_a_casa(client, admin, criar):
    """A varredura move o vencido da farmácia e apenas alerta o da casa do paciente."""
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.alerta import Alerta
    from models.estoque import EstoqueSaldo
    from services import vencidos_service

    paciente, casa = criar.paciente_com_casa("Paciente Vencido")
    produto = criar.produto(nome="Omeprazol 20mg")
    lote = criar.lote(produto, "L-V", str(date.today() - timedelta(days=3)))
    criar.entrada(lote, 100, local_id=1)      # farmácia central
    criar.entrada(lote, 20, local_id=casa)    # casa do paciente

    s = SessionLocal()
    resumo = vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()

    assert resumo["bloqueados"] == 1

    central = s.query(EstoqueSaldo).filter(
        EstoqueSaldo.estLocalId == 1, EstoqueSaldo.estLoteId == lote).first()
    assert float(central.estQuantidade) == 0.0, "a central deveria ter sido esvaziada"

    na_casa = s.query(EstoqueSaldo).filter(
        EstoqueSaldo.estLocalId == casa, EstoqueSaldo.estLoteId == lote).first()
    assert float(na_casa.estQuantidade) == 20.0, "a casa não pode ser movida sem o enfermeiro"

    tipos = {a.aleTipo for a in s.query(Alerta).all()}
    assert "VENCIDO_NA_CASA" in tipos
    assert "LOTE_VENCIDO_BLOQUEADO" in tipos

    # Segunda passada no mesmo dia não duplica o alerta da casa.
    vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()
    na_casa_alertas = s.query(Alerta).filter(Alerta.aleTipo == "VENCIDO_NA_CASA").count()
    assert na_casa_alertas == 1

    # Um novo lote vence na mesma casa: a chave da dedupe é o paciente/casa, não a
    # contagem embutida na mensagem — não pode nascer um segundo alerta não lido.
    produto2 = criar.produto(nome="Dipirona 500mg")
    lote2 = criar.lote(produto2, "L-V2", str(date.today() - timedelta(days=1)))
    criar.entrada(lote2, 5, local_id=casa)

    vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()
    na_casa_alertas_apos_novo_lote = s.query(Alerta).filter(
        Alerta.aleTipo == "VENCIDO_NA_CASA", Alerta.aleLido == False).count()  # noqa: E712
    assert na_casa_alertas_apos_novo_lote == 1, (
        "um segundo lote vencido na mesma casa nao pode duplicar o alerta"
    )
    s.close()


def test_varredura_nao_grava_saldo_de_leitura_obsoleta(client, admin, criar):
    """Regressão: a varredura lê os vencidos SEM lock e depois grava saldo absoluto.

    Entre a leitura e a gravação, outra transação commita um ajuste. Sem
    `populate_existing()` no SELECT ... FOR UPDATE, o SQLAlchemy devolve a
    instância do identity map com o valor pré-lock e a varredura escreve
    `10 - 10 = 0`, evaporando as 5 unidades que o farmacêutico acabara de somar.
    """
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.estoque import EstoqueSaldo, Movimentacao
    from services import estoque_service, vencidos_service

    produto = criar.produto(nome="Amoxicilina 500mg")
    lote = criar.lote(produto, "L-OBSOLETO", str(date.today() - timedelta(days=2)))
    criar.entrada(lote, 10, local_id=1)

    s = SessionLocal()
    try:
        # 1. Leitura SEM lock — é o que a varredura faz antes de mexer no saldo.
        vencidos = estoque_service.lotes_vencidos_no_local(s, 1)
        assert float(vencidos[0][0].estQuantidade) == 10.0

        # 2. Outra transação soma +5 e commita (banco = 15).
        outra = SessionLocal()
        try:
            estoque_service.registrar_ajuste(
                outra, lote_id=lote, local_id=1, quantidade=5, usuario_id=1,
                obs="Ajuste concorrente",
            )
            outra.commit()
        finally:
            outra.close()

        # 3. Só agora a varredura mexe no saldo — precisa enxergar 15, não 10.
        resumo = vencidos_service.varrer_vencidos(s, usuario_id=1)
        s.commit()
        assert resumo["bloqueados"] == 1

        central = s.query(EstoqueSaldo).filter(
            EstoqueSaldo.estLocalId == 1, EstoqueSaldo.estLoteId == lote).first()
        assert float(central.estQuantidade) == 0.0

        quarentena = estoque_service.local_quarentena(s)
        em_quarentena = s.query(EstoqueSaldo).filter(
            EstoqueSaldo.estLocalId == quarentena.locId,
            EstoqueSaldo.estLoteId == lote).first()
        assert float(em_quarentena.estQuantidade) == 15.0, (
            "as 5 unidades do ajuste concorrente sumiram — saldo gravado de leitura obsoleta"
        )

        bloqueio = s.query(Movimentacao).filter(
            Movimentacao.movLoteId == lote,
            Movimentacao.movTipo == "BLOQUEIO").one()
        assert float(bloqueio.movQuantidade) == 15.0, (
            "o livro-razão registrou quantidade diferente do que saiu do saldo"
        )
    finally:
        s.close()


def test_resumo_do_paciente_conta_vencidos_na_casa(client, admin, criar):
    """O enfermeiro descobre o vencido pela Home — o alerta VENCIDO_NA_CASA vai para a
    Coordenação e `GET /alertas` é restrito a ADMINISTRADOR/FARMACEUTICO."""
    from datetime import date, timedelta

    pac, casa = criar.paciente_com_casa("Paciente Home Vencidos")
    email = "enf.home.vencidos@homecare.local"
    enf_id = criar.enfermeiro("Enf Home Vencidos", email)
    criar.vincular(pac, enf_id)
    tok = _token_enfermeiro(client, email)

    # Sem nada vencido na casa, o contador é zero.
    assert client.get(f"/api/v1/pacientes/{pac}/resumo", headers=tok).json()["vencidos"] == 0

    produto = criar.produto(nome="Captopril 25mg")
    lote = criar.lote(produto, "L-HOME-V", str(date.today() - timedelta(days=4)))
    criar.entrada(lote, 12)
    client.post("/api/v1/estoque/transferencia", headers=admin,
                json={"lote_id": lote, "local_origem_id": 1,
                      "local_destino_id": casa, "quantidade": 12})

    assert client.get(f"/api/v1/pacientes/{pac}/resumo", headers=tok).json()["vencidos"] == 1

    # Depois da retirada confirmada pelo enfermeiro, o aviso some da Home.
    r = client.post(f"/api/v1/pacientes/{pac}/vencidos/retirar", headers=tok,
                    json={"itens": [{"lote_id": lote, "quantidade": 12}]})
    assert r.status_code == 200, r.text
    assert client.get(f"/api/v1/pacientes/{pac}/resumo", headers=tok).json()["vencidos"] == 0


def test_quarentena_relata_procedencia(client, admin, criar):
    """GET /estoque/quarentena é o relatório de descarte: precisa dizer de onde veio.

    O mesmo lote bloqueado na farmácia e na casa do paciente aparece com as duas
    procedências, cada uma com a sua quantidade.
    """
    from datetime import date, timedelta

    pac, casa = criar.paciente_com_casa("Paciente Procedencia")
    produto = criar.produto(nome="Metformina 850mg")
    lote = criar.lote(produto, "L-PROC", str(date.today() - timedelta(days=6)))
    criar.entrada(lote, 50)  # 50 na Central
    client.post("/api/v1/estoque/transferencia", headers=admin,
                json={"lote_id": lote, "local_origem_id": 1,
                      "local_destino_id": casa, "quantidade": 20})  # 30 Central / 20 Casa

    # Bloqueio na farmácia (30) e retirada confirmada na casa (20).
    assert client.post("/api/v1/estoque/quarentena", headers=admin, json={
        "local_origem_id": 1, "itens": [{"lote_id": lote, "quantidade": 30}],
    }).status_code == 201
    assert client.post(f"/api/v1/pacientes/{pac}/vencidos/retirar", headers=admin,
                       json={"itens": [{"lote_id": lote, "quantidade": 20}]}).status_code == 200

    itens = client.get("/api/v1/estoque/quarentena", headers=admin).json()
    assert len(itens) == 1
    item = itens[0]
    assert item["loteNumero"] == "L-PROC" and item["quantidade"] == 50.0

    procedencia = {p["localNome"]: p["quantidade"] for p in item["procedencia"]}
    assert procedencia == {"Farmácia Central": 30.0, "Casa Paciente Procedencia": 20.0}, procedencia
    assert all(p["localId"] for p in item["procedencia"])


def test_varredura_agrupa_lotes_num_alerta_so(client, admin, criar):
    """Vários lotes vencidos na central geram UM alerta, não um por lote.

    Um alerta por lote transformaria o painel da Coordenação numa parede de
    avisos quase idênticos, e o farmacêutico pararia de ler.
    """
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.alerta import Alerta
    from services import vencidos_service

    for i, nome in enumerate(("Losartana 50mg", "Paracetamol 750mg", "Amoxicilina 500mg",
                              "Captopril 25mg", "Enalapril 10mg")):
        prod = criar.produto(nome=nome)
        lot = criar.lote(prod, f"LV-{i}", str(date.today() - timedelta(days=10 + i)))
        criar.entrada(lot, 50, local_id=1)

    s = SessionLocal()
    resumo = vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()

    assert resumo["bloqueados"] == 5, "os cinco lotes deveriam ir para a quarentena"

    alertas = s.query(Alerta).filter(Alerta.aleTipo == "LOTE_VENCIDO_BLOQUEADO").all()
    assert len(alertas) == 1, f"esperado 1 alerta agrupado, vieram {len(alertas)}"

    msg = alertas[0].aleMensagem
    assert msg.startswith("5 lotes vencidos"), msg
    assert "e mais 2" in msg, "deveria resumir o excedente em vez de listar tudo"
    assert len(msg) <= 500, "aleMensagem é VARCHAR(500)"
    s.close()


def test_alerta_de_bloqueio_usa_data_brasileira(client, admin, criar):
    """Com um lote só a mensagem traz a validade — e não pode sair em ISO."""
    from datetime import date, timedelta

    from core.database import SessionLocal
    from models.alerta import Alerta
    from services import vencidos_service

    vencimento = date.today() - timedelta(days=7)
    prod = criar.produto(nome="Insulina NPH 100UI")
    lot = criar.lote(prod, "L-INS", str(vencimento))
    criar.entrada(lot, 10, local_id=1)

    s = SessionLocal()
    vencidos_service.varrer_vencidos(s, usuario_id=1)
    s.commit()

    msg = s.query(Alerta).filter(Alerta.aleTipo == "LOTE_VENCIDO_BLOQUEADO").one().aleMensagem
    assert vencimento.strftime("%d/%m/%Y") in msg, msg
    assert vencimento.isoformat() not in msg, f"data ISO vazou para o usuário: {msg}"
    s.close()
