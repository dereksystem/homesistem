"""Configuração da suíte de testes.

Usa um banco isolado `homecare_test` na mesma instância PostgreSQL, criado a
partir de `database/schema.sql`. A variável de ambiente DB_NAME é definida ANTES
de importar a aplicação, então a engine do app aponta para o banco de teste.
"""

import os
import pathlib
import sys

# IMPORTANTE: definir antes de importar core.config / main.
os.environ["DB_NAME"] = "homecare_test"

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

import psycopg  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from core.config import settings  # noqa: E402
from core.security import hash_senha  # noqa: E402

SCHEMA = BACKEND_DIR.parent / "database" / "schema.sql"
ADMIN_EMAIL = "admin@homecare.local"
ADMIN_SENHA = "admin123"
TEST_DB = "homecare_test"

# Tabelas limpas entre os testes (ordem respeita as FKs). Mantém-se o seed:
# admin (Usuario), Farmácia Central (Local) e as Unidades.
# Ordem respeita as FKs (filhos antes dos pais). Local satélite e Paciente são
# tratados à parte por dependerem de Movimentacao/Requisicao já apagadas.
_LIMPAR = [
    "LogAtividade", "Alerta", "EscalaExclusao", "Escala", "Perda",
    "KitItem", "Kit",
    "Movimentacao", "RequisicaoItem", "Requisicao",
    "EstoqueSaldo", "PedidoCompraItem", "PedidoCompra", "Lote",
    "ReceitaItem", "Receita", "Endereco", "PacienteTecnico",
    "ProdutoPrincipio", "Produto", "PrincipioAtivo", "FormaFarmaceutica",
    "Subgrupo", "Grupo", "Fabricante", "Fornecedor",
]


def _connect(dbname: str):
    """Abre uma conexão psycopg (autocommit) ao banco informado."""
    return psycopg.connect(
        host=settings.db_host,
        port=settings.db_port,
        user=settings.db_user,
        password=settings.db_password,
        dbname=dbname,
        autocommit=True,
    )


@pytest.fixture(scope="session", autouse=True)
def _banco_teste():
    """Cria o banco de teste, aplica o schema e o descarta ao final."""
    with _connect("postgres") as adm:
        existe = adm.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB,)
        ).fetchone()
        if not existe:
            adm.execute(f'CREATE DATABASE "{TEST_DB}"')

    with _connect(TEST_DB) as cn:
        # schema.sql é DDL puro (sem GO/CREATE DATABASE): aplica-se de uma vez.
        cn.execute(SCHEMA.read_text(encoding="utf-8"))
        # Define um hash bcrypt real para o admin (o schema deixa um placeholder).
        cn.execute(
            'UPDATE "Usuario" SET "usuSenhaHash" = %s WHERE "usuEmail" = %s',
            (hash_senha(ADMIN_SENHA), ADMIN_EMAIL),
        )

    yield

    # Libera o pool da engine do app antes de derrubar o banco.
    from core.database import engine

    engine.dispose()
    with _connect("postgres") as adm:
        adm.execute(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
            "WHERE datname = %s AND pid <> pg_backend_pid()",
            (TEST_DB,),
        )
        adm.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}"')


@pytest.fixture(autouse=True)
def _limpa_entre_testes():
    """Esvazia as tabelas transacionais/cadastros após cada teste (isola)."""
    yield
    with _connect(TEST_DB) as cn:
        for tabela in _LIMPAR:
            cn.execute(f'DELETE FROM "{tabela}"')
        cn.execute("DELETE FROM \"Local\" WHERE \"locTipo\" = 'SATELITE'")  # após Requisicao/Movimentacao
        cn.execute('DELETE FROM "Paciente"')
        cn.execute('DELETE FROM "Usuario" WHERE "usuEmail" <> %s', (ADMIN_EMAIL,))
        # Restaura nome/senha/grupo do admin (testes de autoatendimento podem alterá-los).
        cn.execute(
            'UPDATE "Usuario" SET "usuNome" = \'Administrador\', "usuGrupoId" = NULL, '
            '"usuSenhaHash" = %s WHERE "usuEmail" = %s',
            (hash_senha(ADMIN_SENHA), ADMIN_EMAIL),
        )
        cn.execute('DELETE FROM "GrupoAcesso"')  # após zerar usuGrupoId dos usuários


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
            # A Casa (satélite) é criada automaticamente no cadastro do paciente.
            locais = client.get("/api/v1/locais", headers=admin, params={"tipo": "SATELITE"}).json()
            casa = next(l["locId"] for l in locais if l["locPacienteId"] == pac)
            return pac, casa

        def enfermeiro(self, nome="Enfermeiro Teste", email="enf.teste@homecare.local"):
            return client.post(
                "/api/v1/usuarios",
                headers=admin,
                json={"usuNome": nome, "usuEmail": email, "usuPerfil": "ENFERMEIRO", "senha": "123456"},
            ).json()["usuId"]

        def vincular(self, paciente_id, usuario_id, horario=None):
            return client.post(
                f"/api/v1/pacientes/{paciente_id}/tecnicos",
                headers=admin,
                json={"usuario_id": usuario_id, "horario": horario},
            )

    return _Fabrica()
