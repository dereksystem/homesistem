import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

export default function CadastroLotes() {
  const [lotes, setLotes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [form, setForm] = useState({ lotProdutoId: "", lotNumero: "", lotValidade: "" });
  const [erro, setErro] = useState("");

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  async function carregar() {
    const [l, p] = await Promise.all([api.get("/lotes"), api.get("/produtos")]);
    setLotes(l.data);
    setProdutos(p.data);
  }
  useEffect(() => { carregar().catch(() => setErro("Falha ao carregar.")); }, []);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/lotes", {
        lotProdutoId: Number(form.lotProdutoId),
        lotNumero: form.lotNumero,
        lotValidade: form.lotValidade,
      });
      setForm({ lotProdutoId: "", lotNumero: "", lotValidade: "" });
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar lote.");
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Lotes</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Controle de lotes</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <select required value={form.lotProdutoId} onChange={set("lotProdutoId")}
                className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">Produto…</option>
          {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
        </select>
        <input required value={form.lotNumero} onChange={set("lotNumero")} placeholder="Nº do lote"
               className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input required type="date" value={form.lotValidade} onChange={set("lotValidade")}
               className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Adicionar</button>
      </form>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr><th className="px-4 py-2">Produto</th><th className="px-4 py-2">Lote</th><th className="px-4 py-2">Validade</th></tr>
          </thead>
          <tbody>
            {lotes.map((l) => (
              <tr key={l.lotId} className="border-t border-gray-100">
                <td className="px-4 py-2 text-gray-800">{prodPorId[l.lotProdutoId] || `Produto ${l.lotProdutoId}`}</td>
                <td className="px-4 py-2 text-gray-600">{l.lotNumero}</td>
                <td className="px-4 py-2 text-gray-600">
                  {new Date(l.lotValidade + "T00:00:00").toLocaleDateString("pt-BR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
