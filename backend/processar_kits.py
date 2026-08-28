"""Processa os kits periódicos vencidos: gera as requisições agendadas.

Rode uma vez por dia (Agendador de Tarefas do Windows / cron). Cada kit ativo
cuja data já chegou gera uma Requisição (PEDIDO) e é reagendado para o próximo
período. Execute a partir da pasta `backend/`.

    python processar_kits.py
"""

from core.database import SessionLocal
from models.usuario import Usuario
from services import kit_service


def main() -> None:
    db = SessionLocal()
    try:
        admin = (
            db.query(Usuario)
            .filter(Usuario.usuPerfil == "ADMINISTRADOR")
            .order_by(Usuario.usuId)
            .first()
        )
        if admin is None:
            print("Nenhum administrador encontrado para registrar as requisições.")
            return

        resultados = kit_service.processar_kits_vencidos(db, admin.usuId)
        db.commit()

        gerados = [r for r in resultados if r.get("ok")]
        print(f"Kits vencidos: {len(resultados)} · requisições geradas: {len(gerados)}")
        for r in resultados:
            if r.get("ok"):
                print(f"  OK   kit #{r['kitId']} '{r['kitNome']}' -> requisição #{r['reqId']}")
            else:
                print(f"  FALHA kit #{r['kitId']} '{r['kitNome']}': {r.get('erro')}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
