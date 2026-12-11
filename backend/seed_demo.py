"""Popular o banco com um conjunto rico de dados de demonstração (idempotente).

Cria/garante: medicamentos (com lotes e estoque na Central), enfermeiros, pacientes
(com Casa satélite), vínculos enfermeiro↔paciente e receitas com consumo diário
(que alimentam o alerta de estoque mínimo).

Uso:  python seed_demo.py
"""

from datetime import date

from core.database import SessionLocal
from core.security import hash_senha
from models.enums import Perfil, TipoLocal, TipoProduto
from models.local import Local
from models.paciente import Paciente, PacienteTecnico, Receita, ReceitaItem
from models.produto import Produto, Unidade
from models.usuario import Usuario
from services import estoque_service

SENHA_PADRAO = "123456"


def run() -> None:
    db = SessionLocal()
    try:
        admin = db.query(Usuario).filter(Usuario.usuEmail == "admin@homecare.local").first()
        usuario_id = admin.usuId if admin else 1

        central = db.query(Local).filter(Local.locTipo == "CENTRAL").first()
        if central is None:
            raise SystemExit("Farmácia Central não encontrada — rode seed.py primeiro.")

        unidade = _obter_unidade(db, "CP", "Comprimido")
        un = _obter_unidade(db, "UN", "Unidade")

        # --- Medicamentos / materiais: (nome, ean, tipo, unidade, lotes[(numero, validade, qtd)]) ---
        catalogo = [
            ("Paracetamol 750mg", "7890000000010", TipoProduto.MEDICAMENTO, unidade,
             [("PARA-A", "2026-07-15", 60), ("PARA-B", "2027-03-01", 120)]),
            ("Amoxicilina 500mg", "7890000000027", TipoProduto.MEDICAMENTO, unidade,
             [("AMOX-A", "2026-08-01", 40), ("AMOX-B", "2027-05-01", 80)]),
            ("Omeprazol 20mg", "7890000000034", TipoProduto.MEDICAMENTO, unidade,
             [("OME-A", "2027-01-10", 90)]),
            ("Losartana 50mg", "7890000000041", TipoProduto.MEDICAMENTO, unidade,
             [("LOS-A", "2026-07-05", 30), ("LOS-B", "2027-09-01", 150)]),
            ("Captopril 25mg", "7890000000096", TipoProduto.MEDICAMENTO, unidade,
             [("CAP-A", "2027-02-20", 100)]),
            ("Insulina NPH 100UI", "7890000000058", TipoProduto.MEDICAMENTO, un,
             [("INS-A", "2026-09-30", 25)]),
            ("Soro Fisiológico 500ml", "7890000000065", TipoProduto.MATERIAL, un,
             [("SF-A", "2028-01-01", 200)]),
            ("Seringa 10ml", "7890000000072", TipoProduto.MATERIAL, un,
             [("SER-A", "2029-01-01", 300)]),
        ]
        produtos = {}
        for nome, ean, tipo, uni, lotes in catalogo:
            prod = _obter_produto(db, nome, ean, tipo, uni.uniId)
            produtos[nome] = prod
            for numero, validade, qtd in lotes:
                lote, criado = _obter_lote(db, prod.proId, numero, validade)
                if criado:  # só lança entrada para lotes novos (idempotência)
                    estoque_service.registrar_entrada(
                        db, lote_id=lote.lotId, local_destino_id=central.locId,
                        quantidade=qtd, usuario_id=usuario_id, obs="Seed demo",
                    )

        # --- Enfermeiros ---
        enfermeiros = {
            "Bruno Costa": "bruno@homecare.local",
            "Carla Dias": "carla@homecare.local",
            "Diego Nunes": "diego@homecare.local",
        }
        usuarios = {}
        for nome, email in enfermeiros.items():
            usuarios[email] = _obter_usuario(db, nome, email)
        ana = db.query(Usuario).filter(Usuario.usuEmail == "enfermeiro@homecare.local").first()

        # --- Pacientes + Casas ---
        nomes_pacientes = ["João Silva", "Antônio Pereira", "Rita Gomes", "Sebastião Alves"]
        pacientes = {}
        for nome in nomes_pacientes:
            pac = _obter_paciente(db, nome)
            pacientes[nome] = pac
            _obter_casa(db, pac)
        maria = db.query(Paciente).filter(Paciente.pacNome == "Maria Demo").first()

        # --- Vínculos enfermeiro <-> paciente ---
        vinculos = [
            (ana, maria), (ana, pacientes["João Silva"]),
            (usuarios["bruno@homecare.local"], pacientes["Antônio Pereira"]),
            (usuarios["bruno@homecare.local"], pacientes["Rita Gomes"]),
            (usuarios["carla@homecare.local"], pacientes["Rita Gomes"]),
            (usuarios["carla@homecare.local"], pacientes["Sebastião Alves"]),
            (usuarios["diego@homecare.local"], maria),
        ]
        for usuario, paciente in vinculos:
            if usuario and paciente:
                _obter_vinculo(db, paciente.pacId, usuario.usuId)

        # --- Receitas com consumo diário (alimentam o estoque mínimo) ---
        receitas = {
            "João Silva": [("Amoxicilina 500mg", 3), ("Omeprazol 20mg", 1)],
            "Antônio Pereira": [("Losartana 50mg", 1), ("Captopril 25mg", 2)],
            "Rita Gomes": [("Paracetamol 750mg", 2), ("Insulina NPH 100UI", 1)],
        }
        for nome_pac, itens in receitas.items():
            pac = pacientes[nome_pac]
            if not db.query(Receita).filter(Receita.recPacienteId == pac.pacId).first():
                receita = Receita(recPacienteId=pac.pacId, recData=date.today(),
                                  recPermanente=True, recObservacao="Receita demo")
                db.add(receita)
                db.flush()
                for nome_prod, consumo in itens:
                    db.add(ReceitaItem(
                        rciReceitaId=receita.recId, rciProdutoId=produtos[nome_prod].proId,
                        rciConsumoDiario=consumo, rciFrequencia="conforme prescrição",
                    ))

        db.commit()
        _resumo(db)
    finally:
        db.close()


# --------------------------------------------------------------------------- #
# get-or-create
# --------------------------------------------------------------------------- #
def _obter_unidade(db, sigla, descricao):
    u = db.query(Unidade).filter(Unidade.uniSigla == sigla).first()
    if u is None:
        u = Unidade(uniSigla=sigla, uniDescricao=descricao)
        db.add(u)
        db.flush()
    return u


def _obter_produto(db, nome, ean, tipo, unidade_id):
    p = db.query(Produto).filter(Produto.proEan == ean).first()
    if p is None:
        p = Produto(proNome=nome, proEan=ean, proUnidadeId=unidade_id, proTipo=tipo.value)
        db.add(p)
        db.flush()
    return p


def _obter_lote(db, produto_id, numero, validade):
    from models.estoque import Lote

    lote = db.query(Lote).filter(Lote.lotProdutoId == produto_id, Lote.lotNumero == numero).first()
    if lote is None:
        lote = Lote(lotProdutoId=produto_id, lotNumero=numero, lotValidade=validade)
        db.add(lote)
        db.flush()
        return lote, True
    return lote, False


def _obter_usuario(db, nome, email):
    u = db.query(Usuario).filter(Usuario.usuEmail == email).first()
    if u is None:
        u = Usuario(usuNome=nome, usuEmail=email, usuPerfil=Perfil.ENFERMEIRO.value,
                    usuSenhaHash=hash_senha(SENHA_PADRAO))
        db.add(u)
        db.flush()
    return u


def _obter_paciente(db, nome):
    p = db.query(Paciente).filter(Paciente.pacNome == nome).first()
    if p is None:
        p = Paciente(pacNome=nome)
        db.add(p)
        db.flush()
    return p


def _obter_casa(db, paciente):
    casa = db.query(Local).filter(Local.locTipo == "SATELITE",
                                  Local.locPacienteId == paciente.pacId).first()
    if casa is None:
        casa = Local(locNome=f"Casa de {paciente.pacNome}", locTipo=TipoLocal.SATELITE.value,
                     locPacienteId=paciente.pacId)
        db.add(casa)
        db.flush()
    return casa


def _obter_vinculo(db, paciente_id, usuario_id):
    v = db.query(PacienteTecnico).filter(PacienteTecnico.ptcPacienteId == paciente_id,
                                         PacienteTecnico.ptcUsuarioId == usuario_id).first()
    if v is None:
        db.add(PacienteTecnico(ptcPacienteId=paciente_id, ptcUsuarioId=usuario_id,
                               ptcHorario="Seg-Sex 08:00-17:00"))
        db.flush()


def _resumo(db):
    from sqlalchemy import func

    def n(model):
        return db.query(func.count()).select_from(model).scalar()

    print("Seed demo concluído. Estado do banco:")
    print(f"  Usuários : {n(Usuario)}  (enfermeiros: "
          f"{db.query(func.count()).select_from(Usuario).filter(Usuario.usuPerfil=='ENFERMEIRO').scalar()})")
    print(f"  Pacientes: {n(Paciente)}")
    print(f"  Produtos : {n(Produto)}")
    print(f"  Receitas : {n(Receita)}")
    print(f"  Vínculos : {n(PacienteTecnico)}")


if __name__ == "__main__":
    run()
