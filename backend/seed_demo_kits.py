"""Dados de demonstração das funções novas — Kits periódicos (idempotente).

- Backfill: garante a Casa (satélite) de TODOS os pacientes existentes.
- Cria pacientes extras de demonstração (com Casa automática).
- Cadastra kits periódicos com itens para vários pacientes.
- Gera uma requisição de exemplo a partir de um kit recém-criado.

Uso:  python seed_demo_kits.py   (rode após seed.py e seed_demo.py)
"""

from datetime import date, timedelta

from core.database import SessionLocal
from models.paciente import Kit, KitItem, Paciente
from models.produto import Produto
from models.usuario import Usuario
from services import estoque_service, kit_service


def _produto(db, nome):
    return db.query(Produto).filter(Produto.proNome == nome).first()


def _obter_paciente(db, nome):
    p = db.query(Paciente).filter(Paciente.pacNome == nome).first()
    if p is None:
        p = Paciente(pacNome=nome)
        db.add(p)
        db.flush()
    return p


def _criar_kit(db, paciente_id, nome, intervalo, proxima, itens, usuario_id):
    """get-or-create de um kit. Retorna (kit, criado)."""
    kit = (
        db.query(Kit)
        .filter(Kit.kitPacienteId == paciente_id, Kit.kitNome == nome)
        .first()
    )
    if kit is not None:
        return kit, False
    kit = Kit(
        kitPacienteId=paciente_id, kitNome=nome, kitIntervaloDias=intervalo,
        kitProximaData=proxima, kitAtivo=True, kitUsuarioId=usuario_id,
    )
    db.add(kit)
    db.flush()
    for nome_prod, qtd in itens:
        p = _produto(db, nome_prod)
        if p is not None:
            db.add(KitItem(kiiKitId=kit.kitId, kiiProdutoId=p.proId, kiiQuantidade=qtd))
    db.flush()
    return kit, True


def run() -> None:
    db = SessionLocal()
    try:
        admin = db.query(Usuario).filter(Usuario.usuEmail == "admin@homecare.local").first()
        usuario_id = admin.usuId if admin else 1
        hoje = date.today()

        # --- Backfill de Casas para todos os pacientes ---
        criadas = 0
        for pac in db.query(Paciente).all():
            ja_tem = db.query(estoque_service.Local).filter(
                estoque_service.Local.locTipo == "SATELITE",
                estoque_service.Local.locPacienteId == pac.pacId,
            ).first()
            if ja_tem is None:
                estoque_service.garantir_casa_do_paciente(db, pac.pacId)
                criadas += 1

        # --- Pacientes extras de demonstração (Casa criada automaticamente) ---
        extras = ["Helena Martins", "Carlos Souza", "Beatriz Lima"]
        for nome in extras:
            pac = _obter_paciente(db, nome)
            estoque_service.garantir_casa_do_paciente(db, pac.pacId)

        def pid(nome):
            p = db.query(Paciente).filter(Paciente.pacNome == nome).first()
            return p.pacId if p else None

        # --- Kits periódicos: (paciente, nome, intervalo, próxima, itens[(produto, qtd)]) ---
        defs = [
            ("Maria Demo", "Kit semanal de curativos", 7, hoje,
             [("Soro Fisiológico 500ml", 4), ("Seringa 10ml", 6)]),
            ("João Silva", "Kit mensal de medicação", 30, hoje + timedelta(days=3),
             [("Amoxicilina 500mg", 30), ("Omeprazol 20mg", 10)]),
            ("Rita Gomes", "Kit quinzenal", 14, hoje + timedelta(days=7),
             [("Paracetamol 750mg", 20), ("Insulina NPH 100UI", 5)]),
            ("Helena Martins", "Kit semanal básico", 7, hoje,
             [("Soro Fisiológico 500ml", 2), ("Paracetamol 750mg", 14)]),
            ("Carlos Souza", "Kit mensal hipertensão", 30, hoje + timedelta(days=10),
             [("Losartana 50mg", 30), ("Captopril 25mg", 60)]),
        ]
        novos = 0
        primeiro_novo = None
        for nome_pac, nome_kit, intervalo, proxima, itens in defs:
            p_id = pid(nome_pac)
            if p_id is None:
                continue
            kit, criado = _criar_kit(db, p_id, nome_kit, intervalo, proxima, itens, usuario_id)
            if criado:
                novos += 1
                if primeiro_novo is None and kit.itens:
                    primeiro_novo = kit

        # --- Gera uma requisição de exemplo a partir de um kit recém-criado ---
        req_exemplo = None
        if primeiro_novo is not None:
            try:
                req = kit_service.gerar_requisicao_do_kit(db, primeiro_novo, usuario_id)
                req_exemplo = req.reqId
            except Exception as e:  # noqa: BLE001
                print(f"  (aviso) não gerei requisição de exemplo: {e}")

        db.commit()

        print("Seed de kits concluído.")
        print(f"  Casas criadas no backfill : {criadas}")
        print(f"  Kits novos cadastrados     : {novos}")
        if req_exemplo:
            print(f"  Requisição de exemplo      : #{req_exemplo} (gerada de um kit)")
        from sqlalchemy import func
        print(f"  Total de kits no banco     : {db.query(func.count()).select_from(Kit).scalar()}")
        print(f"  Total de pacientes         : {db.query(func.count()).select_from(Paciente).scalar()}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
