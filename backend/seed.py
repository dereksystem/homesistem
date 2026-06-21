"""Cria/atualiza o usuário Administrador inicial com hash bcrypt real.

Rode UMA vez após criar o schema (database/schema.sql):
    python seed.py

E-mail e senha vêm do .env (SEED_ADMIN_EMAIL / SEED_ADMIN_SENHA).
Este script substitui o placeholder de senha deixado no schema.sql.
"""

from core.config import settings
from core.database import SessionLocal
from core.security import hash_senha
from models.enums import Perfil
from models.usuario import Usuario


def main() -> None:
    db = SessionLocal()
    try:
        email = settings.seed_admin_email
        admin = db.query(Usuario).filter(Usuario.usuEmail == email).first()

        if admin is None:
            admin = Usuario(
                usuNome="Administrador",
                usuEmail=email,
                usuPerfil=Perfil.ADMINISTRADOR.value,
                usuAtivo=True,
                usuSenhaHash=hash_senha(settings.seed_admin_senha),
            )
            db.add(admin)
            acao = "criado"
        else:
            admin.usuSenhaHash = hash_senha(settings.seed_admin_senha)
            admin.usuAtivo = True
            acao = "atualizado"

        db.commit()
        print(f"Administrador {acao}: {email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
