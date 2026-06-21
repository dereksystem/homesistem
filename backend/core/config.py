"""Configurações da aplicação, carregadas de variáveis de ambiente / arquivo .env."""

from functools import cached_property
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings globais. Os nomes mapeiam variáveis de ambiente (case-insensitive)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Banco de dados (SQL Server)
    db_driver: str = "ODBC Driver 17 for SQL Server"
    db_server: str = "localhost"
    db_name: str = "HomeCare"
    db_user: str = "sa"
    db_password: str = ""
    db_trusted_connection: bool = False

    # JWT
    jwt_secret: str = "troque-este-segredo-em-producao"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 480

    # Seed
    seed_admin_email: str = "admin@homecare.local"
    seed_admin_senha: str = "admin123"

    # Estoque mínimo sugerido = consumo diário da receita x dias de cobertura.
    dias_cobertura_estoque: int = 7

    @cached_property
    def database_url(self) -> str:
        """Monta a URL de conexão SQLAlchemy para o SQL Server via pyodbc."""
        base = f"DRIVER={{{self.db_driver}}};SERVER={self.db_server};DATABASE={self.db_name};"
        if self.db_trusted_connection:
            credenciais = "Trusted_Connection=yes;"
        else:
            credenciais = f"UID={self.db_user};PWD={self.db_password};"
        # TrustServerCertificate aceita o certificado autoassinado de instâncias locais.
        conexao = base + credenciais + "TrustServerCertificate=yes;"
        return "mssql+pyodbc:///?odbc_connect=" + quote_plus(conexao)


settings = Settings()
