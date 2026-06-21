"""Configuração da suíte de testes.

Usa um banco isolado `HomeCare_Test` na mesma instância (HOMESISTEM), criado a
partir de `database/schema.sql`. A variável de ambiente DB_NAME é definida ANTES
de importar a aplicação, então a engine do app aponta para o banco de teste.
"""

import os
import pathlib
import re
import sys

# IMPORTANTE: definir antes de importar core.config / main.
os.environ["DB_NAME"] = "HomeCare_Test"

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

import pyodbc  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from core.config import settings  # noqa: E402
from core.security import hash_senha  # noqa: E402

SCHEMA = BACKEND_DIR.parent / "database" / "schema.sql"
ADMIN_EMAIL = "admin@homecare.local"
ADMIN_SENHA = "admin123"

# Tabelas limpas entre os testes (ordem respeita as FKs). Mantém-se o seed:
# admin (Usuario), Farmácia Central (Local) e as Unidades.
# Ordem respeita as FKs (filhos antes dos pais). Local satélite e Paciente são
# tratados à parte por dependerem de Movimentacao/Requisicao já apagadas.
_LIMPAR = [
    "LogAtividade", "Alerta", "Movimentacao", "RequisicaoItem", "Requisicao",
    "EstoqueSaldo", "PedidoCompraItem", "PedidoCompra", "Lote",
    "ReceitaItem", "Receita", "Endereco", "PacienteTecnico",
    "Produto", "Subgrupo", "Grupo", "Fabricante", "Fornecedor",
]


def _conexao(database: str) -> str:
    return (
        f"DRIVER={{{settings.db_driver}}};SERVER={settings.db_server};"
        f"DATABASE={database};UID={settings.db_user};PWD={settings.db_password};"
        "TrustServerCertificate=yes;"
    )


@pytest.fixture(scope="session", autouse=True)
def _banco_teste():
    """Cria o banco de teste, aplica o schema e o descarta ao final."""
    master = pyodbc.connect(_conexao("master"), autocommit=True)
    master.cursor().execute("IF DB_ID('HomeCare_Test') IS NULL CREATE DATABASE HomeCare_Test")
    master.close()

    cn = pyodbc.connect(_conexao("HomeCare_Test"), autocommit=True)
    cur = cn.cursor()
    sql = SCHEMA.read_text(encoding="utf-8")
    for lote in re.split(r"(?im)^\s*GO\s*$", sql):
        trecho = lote.strip()
        if not trecho:
            continue
        # Pula a criação/seleção do banco "HomeCare" (estamos em HomeCare_Test).
        if "CREATE DATABASE" in trecho.upper() or re.match(r"(?i)^USE\s+HomeCare", trecho):
            continue
        cur.execute(trecho)
        while cur.nextset():
            pass
    # Define um hash bcrypt real para o admin (o schema deixa um placeholder).
    cur.execute(
        "UPDATE Usuario SET usuSenhaHash=? WHERE usuEmail=?", hash_senha(ADMIN_SENHA), ADMIN_EMAIL
    )
    cn.close()

    yield

    master = pyodbc.connect(_conexao("master"), autocommit=True)
    master.cursor().execute(
        "ALTER DATABASE HomeCare_Test SET SINGLE_USER WITH ROLLBACK IMMEDIATE; "
        "DROP DATABASE HomeCare_Test"
    )
    master.close()


@pytest.fixture(autouse=True)
def _limpa_entre_testes():
    """Esvazia as tabelas transacionais/cadastros após cada teste (isola)."""
    yield
    cn = pyodbc.connect(_conexao("HomeCare_Test"), autocommit=True)
    cur = cn.cursor()
    for tabela in _LIMPAR:
        cur.execute(f"DELETE FROM {tabela}")
    cur.execute("DELETE FROM [Local] WHERE locTipo='SATELITE'")  # após Requisicao/Movimentacao
    cur.execute("DELETE FROM Paciente")
    cur.execute("DELETE FROM Usuario WHERE usuEmail<>?", ADMIN_EMAIL)
    # Restaura nome/senha/grupo do admin (testes de autoatendimento podem alterá-los).
    cur.execute(
        "UPDATE Usuario SET usuNome='Administrador', usuGrupoId=NULL, usuSenhaHash=? WHERE usuEmail=?",
        hash_senha(ADMIN_SENHA), ADMIN_EMAIL,
    )
    cur.execute("DELETE FROM GrupoAcesso")  # após zerar usuGrupoId dos usuários
    cn.close()


@pytest.fixture
def client():
    import main

    return TestClient(main.app)


@pytest.fixture
def admin(client):
    """Headers de autenticação do administrador."""
    r = client.post(
        "/api/v1/auth/login",
        data={"username": ADMIN_EMAIL, "password": ADMIN_SENHA},
    )
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def criar(client, admin):
    """Atalhos de criação de entidades para os testes (usa unidade seed id=1)."""

    class _Fabrica:
        def produto(self, nome="Produto X", ean=None, tipo="MEDICAMENTO"):
            return client.post(
                "/api/v1/produtos",
                headers=admin,
                json={"proNome": nome, "proEan": ean, "proUnidadeId": 1, "proTipo": tipo},
            ).json()["proId"]

        def lote(self, produto_id, numero, validade):
            return client.post(
                "/api/v1/lotes",
                headers=admin,
                json={"lotProdutoId": produto_id, "lotNumero": numero, "lotValidade": validade},
            ).json()["lotId"]

        def entrada(self, lote_id, quantidade, local_id=1):
            return client.post(
                "/api/v1/estoque/entrada",
                headers=admin,
                json={"lote_id": lote_id, "local_destino_id": local_id, "quantidade": quantidade},
            )

        def paciente_com_casa(self, nome="Paciente Teste"):
            pac = client.post("/api/v1/pacientes", headers=admin, json={"pacNome": nome}).json()["pacId"]
            casa = client.post(
                "/api/v1/locais",
                headers=admin,
                json={"locNome": f"Casa {nome}", "locTipo": "SATELITE", "locPacienteId": pac},
            ).json()["locId"]
            return pac, casa

    return _Fabrica()
