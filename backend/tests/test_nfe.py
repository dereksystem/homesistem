"""Testes da importação de NF-e."""

XML_COM_RASTRO = b"""<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe>
<infNFe Id="NFe35200114200166000187550010000000071234567890" versao="4.00">
<ide><nNF>71</nNF><dhEmi>2026-06-10T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>14200166000187</CNPJ><xNome>Distribuidora Teste</xNome></emit>
<det nItem="1"><prod><cProd>MED1</cProd><cEAN>7891111111111</cEAN><xProd>Amoxicilina 500mg</xProd>
<uCom>CX</uCom><qCom>30.0000</qCom><vUnCom>2.50</vUnCom><vProd>75.00</vProd>
<rastro><nLote>LT1</nLote><qLote>20.000</qLote><dVal>2026-08-01</dVal></rastro>
<rastro><nLote>LT2</nLote><qLote>10.000</qLote><dVal>2027-02-01</dVal></rastro></prod></det>
<det nItem="2"><prod><cProd>MAT1</cProd><cEAN>SEM GTIN</cEAN><xProd>Seringa 10ml</xProd>
<uCom>UN</uCom><qCom>100.0000</qCom><vUnCom>0.30</vUnCom><vProd>30.00</vProd></prod></det>
</infNFe></NFe></nfeProc>"""


def test_importar_nfe(client, admin):
    r = client.post(
        "/api/v1/nfe/importar",
        headers=admin,
        files={"arquivo": ("nota.xml", XML_COM_RASTRO, "text/xml")},
    )
    assert r.status_code == 200
    resumo = r.json()
    assert resumo["nota_numero"] == "71"
    assert resumo["fornecedor"] == "Distribuidora Teste"
    assert resumo["produtos_criados"] == 2
    assert resumo["lotes_criados"] == 2
    assert resumo["entradas_lancadas"] == 2
    # Item sem <rastro> fica pendente.
    assert "Seringa 10ml" in resumo["itens_pendentes"]

    # Estoque da Central recebeu os dois lotes.
    saldo = {s["loteNumero"]: s["quantidade"] for s in client.get("/api/v1/estoque/saldo/1", headers=admin).json()}
    assert saldo["LT1"] == 20 and saldo["LT2"] == 10

    # Busca por EAN encontra o produto cadastrado automaticamente.
    assert client.get("/api/v1/produtos/por-ean/7891111111111", headers=admin).status_code == 200


def test_xml_invalido(client, admin):
    r = client.post(
        "/api/v1/nfe/importar",
        headers=admin,
        files={"arquivo": ("ruim.xml", b"<not-nfe/>", "text/xml")},
    )
    assert r.status_code == 400
