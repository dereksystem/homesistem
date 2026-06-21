"""Engine, sessão e Base declarativa do SQLAlchemy."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from .config import settings

# A engine é "lazy": só abre conexão quando a primeira query roda.
# Assim a aplicação importa normalmente mesmo sem um SQL Server disponível.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,     # valida a conexão antes de usar (evita conexões mortas)
    fast_executemany=True,  # acelera inserts em lote no driver SQL Server
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Dependency do FastAPI que fornece uma sessão por requisição."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
