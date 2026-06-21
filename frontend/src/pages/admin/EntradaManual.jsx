import { useEffect, useState } from "react";
import api from "../../api/client.js";

export default function EntradaManual() {
  const [produtos, setProdutos] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [central, setCentral] = useState(null);
  const [produtoId, setProdutoId] = useState("");
  const [loteId, setLoteId] = useState("");
  const [novoLote, setNovoLote] = useState({ numero: "", validade: "" });
  const [quantidade, setQuantidade] = useState(1);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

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
    setErro(""); setOk("");
    try {
      let lote = loteId;
      // Lote novo: cria antes de lançar a entrada.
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
      setOk("Entrada lançada na Farmácia Central.");
      setProdutoId(""); setLoteId(""); setNovoLote({ numero: "", validade: "" }); setQuantidade(1);
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao lançar a entrada.");
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold text-gray-800">Entrada manual (sem XML)</h1>
      <p className="text-sm text-gray-500">Lança entrada de estoque na Farmácia Central.</p>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}
      {ok && <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{ok}</div>}

      <form onSubmit={lancar} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Produto</label>
          <select required value={produtoId} onChange={(e) => setProdutoId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
            <option value="">Selecione…</option>
            {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
          </select>
        </div>

        {produtoId && (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Lote</label>
            <select required value={loteId} onChange={(e) => setLoteId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">Selecione…</option>
              {lotes.map((l) => (
                <option key={l.lotId} value={l.lotId}>
                  {l.lotNumero} (val. {new Date(l.lotValidade + "T00:00:00").toLocaleDateString("pt-BR")})
                </option>
              ))}
              <option value="novo">+ Novo lote…</option>
            </select>
          </div>
        )}

        {loteId === "novo" && (
          <div className="flex gap-2">
            <input required placeholder="Nº do lote" value={novoLote.numero}
                   onChange={(e) => setNovoLote((n) => ({ ...n, numero: e.target.value }))}
                   className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <input required type="date" value={novoLote.validade}
                   onChange={(e) => setNovoLote((n) => ({ ...n, validade: e.target.value }))}
                   className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Quantidade</label>
          <input required type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)}
                 className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        </div>

        <button className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white">Lançar entrada</button>
      </form>
    </div>
  );
}
