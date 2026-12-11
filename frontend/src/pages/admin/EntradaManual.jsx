import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Btn, Card, Input, PageHeader, Select } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";

export default function EntradaManual() {
  const [produtos, setProdutos] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [central, setCentral] = useState(null);
  const [produtoId, setProdutoId] = useState("");
  const [loteId, setLoteId] = useState("");
  const [novoLote, setNovoLote] = useState({ numero: "", validade: "" });
  const [quantidade, setQuantidade] = useState(1);
  const toast = useToast();

  useEffect(() => {
    api.get("/produtos").then((r) => setProdutos(r.data));
    api.get("/locais", { params: { tipo: "CENTRAL" } }).then((r) => setCentral(r.data[0]?.locId));
  }, []);

  useEffect(() => {
    if (produtoId) api.get("/lotes", { params: { produto_id: produtoId } }).then((r) => setLotes(r.data));
    else setLotes([]);
    setLoteId("");
  }, [produtoId]);

  async function lancar(e) {
    e.preventDefault();
    try {
      let lote = loteId;
      if (loteId === "novo") {
        const { data } = await api.post("/lotes", {
          lotProdutoId: Number(produtoId),
          lotNumero: novoLote.numero,
          lotValidade: novoLote.validade,
        });
        lote = data.lotId;
      }
      await api.post("/estoque/entrada", {
        lote_id: Number(lote),
        local_destino_id: central,
        quantidade: Number(quantidade),
        obs: "Entrada manual",
      });
      toast.success("Entrada lançada na Farmácia Central.");
      setProdutoId(""); setLoteId(""); setNovoLote({ numero: "", validade: "" }); setQuantidade(1);
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao lançar a entrada.");
    }
  }

  const lbl = "mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint";

  return (
    <div className="max-w-2xl">
      <PageHeader title="Entrada manual" subtitle="Lança entrada de estoque na Farmácia Central (sem XML)" />

      <Card className="p-5">
        <form onSubmit={lancar} className="space-y-3">
          <div>
            <label className={lbl}>Produto</label>
            <Select required value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
              <option value="">Selecione…</option>
              {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
            </Select>
          </div>

          {produtoId && (
            <div>
              <label className={lbl}>Lote</label>
              <Select required value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                <option value="">Selecione…</option>
                {lotes.map((l) => (
                  <option key={l.lotId} value={l.lotId}>
                    {l.lotNumero} (val. {new Date(l.lotValidade + "T00:00:00").toLocaleDateString("pt-BR")})
                  </option>
                ))}
                <option value="novo">+ Novo lote…</option>
              </Select>
            </div>
          )}

          {loteId === "novo" && (
            <div className="flex gap-2">
              <Input className="flex-1" required placeholder="Nº do lote" value={novoLote.numero}
                     onChange={(e) => setNovoLote((n) => ({ ...n, numero: e.target.value }))} />
              <Input className="w-44" required type="date" value={novoLote.validade}
                     onChange={(e) => setNovoLote((n) => ({ ...n, validade: e.target.value }))} />
            </div>
          )}

          <div>
            <label className={lbl}>Quantidade</label>
            <Input className="w-32" required type="number" min="1" value={quantidade}
                   onChange={(e) => setQuantidade(e.target.value)} />
          </div>

          <Btn type="submit" className="h-[38px] w-full">Lançar entrada</Btn>
        </form>
      </Card>
    </div>
  );
}
