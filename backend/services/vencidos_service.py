"""Varredura diária de lotes vencidos.

Na farmácia central o bloqueio é automático — a farmácia controla o material
fisicamente. Nas casas dos pacientes a varredura apenas alerta: o saldo só sai
quando o enfermeiro confirmar que separou o medicamento, senão o sistema passaria
a divergir do que está de fato na casa.
"""

from sqlalchemy.orm import Session

from models.alerta import Alerta
from models.local import Local
from services import estoque_service


def _ja_alertado(db: Session, tipo: str, mensagem: str) -> bool:
    """Há alerta não lido idêntico? Evita repetir o aviso a cada varredura."""
    return (
        db.query(Alerta)
        .filter(Alerta.aleTipo == tipo, Alerta.aleMensagem == mensagem, Alerta.aleLido == False)  # noqa: E712
        .first()
        is not None
    )


def _data_br(data) -> str:
    """Formata a data no padrão brasileiro. A mensagem do alerta é lida por
    pessoas, então não pode sair em ISO (2026-07-05 em vez de 05/07/2026)."""
    return data.strftime("%d/%m/%Y")


# Quantos lotes são citados pelo nome antes de resumir em "e mais N".
_LOTES_CITADOS = 3


def _mensagem_bloqueio(movidos: list[tuple]) -> str:
    """Monta a mensagem do bloqueio automático, singular ou agrupada.

    Com um lote só vale dar o detalhe completo, incluindo a validade. Com
    vários, a lista é truncada para a mensagem caber em `aleMensagem`
    (VARCHAR(500)) e continuar legível de relance.
    """
    if len(movidos) == 1:
        lote, produto = movidos[0]
        return (
            f"Lote {lote.lotNumero} de {produto.proNome} venceu em "
            f"{_data_br(lote.lotValidade)} e foi movido para a quarentena."
        )

    citados = ", ".join(
        f"{produto.proNome} (lote {lote.lotNumero})" for lote, produto in movidos[:_LOTES_CITADOS]
    )
    resto = len(movidos) - _LOTES_CITADOS
    if resto > 0:
        citados += f" e mais {resto}"
    return f"{len(movidos)} lotes vencidos foram movidos para a quarentena: {citados}."


def varrer_vencidos(db: Session, usuario_id: int) -> dict:
    """Bloqueia os vencidos da central e alerta os das casas. Não commita."""
    bloqueados = 0
    alertas = 0

    for central in db.query(Local).filter(Local.locTipo == "CENTRAL", Local.locAtivo == True):  # noqa: E712
        movidos: list[tuple] = []
        for _saldo, lote, produto in estoque_service.lotes_vencidos_no_local(db, central.locId):
            # Sem `quantidade`: o serviço relê o saldo já sob lock. A tupla acima veio
            # de uma consulta sem lock e pode estar desatualizada quando chegarmos aqui.
            estoque_service.enviar_para_quarentena(
                db, local_origem_id=central.locId, lote_id=lote.lotId,
                usuario_id=usuario_id, obs="Bloqueio automático por vencimento",
            )
            bloqueados += 1
            movidos.append((lote, produto))

        # Um alerta por varredura, não um por lote: com dezenas de lotes vencidos
        # o painel da Coordenação viraria uma parede de avisos quase idênticos e
        # o farmacêutico pararia de ler. O detalhe lote a lote está no relatório
        # de quarentena, que é onde se age sobre ele.
        if movidos:
            db.add(Alerta(
                aleTipo="LOTE_VENCIDO_BLOQUEADO",
                aleMensagem=_mensagem_bloqueio(movidos),
                aleDestinoPerfil="FARMACEUTICO",
            ))
            alertas += 1

    for casa in db.query(Local).filter(Local.locTipo == "SATELITE", Local.locAtivo == True):  # noqa: E712
        vencidos = estoque_service.lotes_vencidos_no_local(db, casa.locId)
        if not vencidos:
            continue
        mensagem = (
            f"Há itens vencidos na {casa.locNome}. "
            "O enfermeiro precisa separar e confirmar a retirada."
        )
        if _ja_alertado(db, "VENCIDO_NA_CASA", mensagem):
            continue
        db.add(Alerta(
            aleTipo="VENCIDO_NA_CASA",
            aleMensagem=mensagem,
            aleDestinoPerfil="FARMACEUTICO",
        ))
        alertas += 1

    db.flush()
    return {"bloqueados": bloqueados, "alertas": alertas}
