"""Configurações da aplicação, carregadas de variáveis de ambiente / arquivo .env."""

from functools import cached_property
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings globais. Os nomes mapeiam variáveis de ambiente (case-insensitive)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Banco de dados (PostgreSQL)
    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str = "homecare"
    db_user: str = "postgres"
    db_password: str = ""

    # JWT
    jwt_secret: str = "troque-este-segredo-em-producao"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480

    # Seed
    seed_admin_email: str = "admin@homecare.local"
    seed_admin_senha: str = "admin123"

    # Estoque mínimo sugerido = consumo diário da receita x dias de cobertura.
    dias_cobertura_estoque: int = 7

    # Agendador interno de kits (gera requisições dos kits vencidos sem cron externo).
    # Ideal para deploy online: roda dentro do próprio backend.
    kit_scheduler_enabled: bool = True
    kit_scheduler_intervalo_seg: int = 3600  # de quanto em quanto tempo verifica (1h)

    @cached_property
    def database_url(self) -> str:
        """Monta a URL de conexão SQLAlchemy para o PostgreSQL via psycopg (v3)."""
        senha = quote_plus(self.db_password)
        return (
            f"postgresql+psycopg://{self.db_user}:{senha}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )


settings = Settings()
