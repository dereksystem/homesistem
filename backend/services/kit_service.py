"""Geração de requisições a partir dos Kits periódicos do paciente.

Cada Kit ativo gera uma Requisição (PEDIDO) a cada `kitIntervaloDias`. O
`processar_kits_vencidos` é chamado pela rota de processamento (ou por um job
agendado no SO) para criar as requisições dos kits cuja data já chegou.
"""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from models.enums import NivelUrgencia
from models.paciente import Kit
from services import requisicao_service


def gerar_requisicao_do_kit(db: Session, kit: Kit, usuario_id: int):
    """Cria uma requisição PEDIDO com os itens do kit e reagenda a próxima data."""
    itens = [
        {"produto_id": i.kiiProdutoId, "quantidade": float(i.kiiQuantidade)}
        for i in kit.itens
    ]
    if not itens:
        raise requisicao_service.RequisicaoError("O kit não tem itens para enviar.")

    req = requisicao_service.criar_requisicao(
        db,
        paciente_id=kit.kitPacienteId,
        itens=itens,
        usuario_id=usuario_id,
        urgencia=NivelUrgencia.PADRAO,
        cobertura_dias=kit.kitIntervaloDias,
    )
    hoje = date.today()
    kit.kitUltimaGeracao = hoje
    kit.kitProximaData = hoje + timedelta(days=kit.kitIntervaloDias)
    db.flush()
    return req


def processar_kits_vencidos(db: Session, usuario_id: int, hoje: date | None = None) -> list[dict]:
    """Gera requisições para todos os kits ativos cuja `kitProximaData` já chegou.

    Gera no máximo uma requisição por kit (reagenda para hoje + intervalo, sem
    acumular atrasos). Falhas (ex.: paciente sem Casa) são reportadas, não param o lote.
    """
    hoje = hoje or date.today()
    kits = (
        db.query(Kit)
        .filter(Kit.kitAtivo == True, Kit.kitProximaData <= hoje)  # noqa: E712
        .all()
    )
    resultados = []
    for kit in kits:
        if not kit.itens:
            continue
        base = {"kitId": kit.kitId, "kitNome": kit.kitNome, "pacienteId": kit.kitPacienteId}
        try:
            req = gerar_requisicao_do_kit(db, kit, usuario_id)
            resultados.append({**base, "reqId": req.reqId, "ok": True})
        except Exception as e:  # noqa: BLE001 — um kit problemático não pode parar os demais
            resultados.append({**base, "erro": str(e), "ok": False})
    return resultados
