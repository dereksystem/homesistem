"""Enums que espelham as CHECK constraints do schema.sql."""

import enum


class Perfil(str, enum.Enum):
    ADMINISTRADOR = "ADMINISTRADOR"
    FARMACEUTICO = "FARMACEUTICO"
    ENFERMEIRO = "ENFERMEIRO"


class TipoLocal(str, enum.Enum):
    CENTRAL = "CENTRAL"
    SATELITE = "SATELITE"
    BLOQUEIO = "BLOQUEIO"  # almoxarifado global de quarentena (lotes vencidos)


class TipoEndereco(str, enum.Enum):
    PRINCIPAL = "PRINCIPAL"
    ENTREGA = "ENTREGA"


class TipoProduto(str, enum.Enum):
    MEDICAMENTO = "MEDICAMENTO"
    MATERIAL = "MATERIAL"


class TipoMovimentacao(str, enum.Enum):
    ENTRADA = "ENTRADA"
    SAIDA = "SAIDA"
    TRANSFERENCIA = "TRANSFERENCIA"
    BAIXA = "BAIXA"
    AJUSTE = "AJUSTE"
    PERDA = "PERDA"  # baixa por perda de dosagem (lançada pelo enfermeiro)
    BLOQUEIO = "BLOQUEIO"  # lote vencido movido para a quarentena


class StatusRequisicao(str, enum.Enum):
    PEDIDO = "PEDIDO"
    SEPARADO = "SEPARADO"
    ENVIADO = "ENVIADO"
    ENTREGUE = "ENTREGUE"
    CONFIRMADO = "CONFIRMADO"
    CONFIRMADO_COM_FALTA = "CONFIRMADO_COM_FALTA"
    RECUSADO = "RECUSADO"


class NivelUrgencia(str, enum.Enum):
    PADRAO = "PADRAO"
    RAPIDO = "RAPIDO"
    EMERGENCIA = "EMERGENCIA"
