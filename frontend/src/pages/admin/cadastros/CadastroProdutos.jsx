import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

export default function CadastroProdutos() {
  const [produtos, setProdutos] = useState([]);
  const [unidades, setUnidades] = useState([]);
  const [form, setForm] = useState({ proNome: "", proEan: "", proUnidadeId: "", proTipo: "MEDICAMENTO" });
  const [erro, setErro] = useState("");

  async function carregar() {
    const [p, u] = await Promise.all([api.get("/produtos"), api.get("/apoio/unidades")]);
    setProdutos(p.data);
    setUnidades(u.data);
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
  }, []);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/produtos", {
        proNome: form.proNome,
        proEan: form.proEan || null,
        proUnidadeId: Number(form.proUnidadeId),
        proTipo: form.proTipo,
      });
      setForm({ proNome: "", proEan: "", proUnidadeId: "", proTipo: "MEDICAMENTO" });
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar produto.");
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Produtos</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Produtos</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <input value={form.proNome} onChange={set("proNome")} required placeholder="Nome"
               className="col-span-2 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input value={form.proEan} onChange={set("proEan")} placeholder="EAN (código de barras)"
               className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <select value={form.proUnidadeId} onChange={set("proUnidadeId")} required
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">Unidade…</option>
          {unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla} — {u.uniDescricao}</option>)}
        </select>
        <select value={form.proTipo} onChange={set("proTipo")}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="MEDICAMENTO">Medicamento</option>
          <option value="MATERIAL">Material</option>
        </select>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Adicionar</button>
      </form>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr><th className="px-4 py-2">Produto</th><th className="px-4 py-2">EAN</th><th className="px-4 py-2">Tipo</th></tr>
          </thead>
          <tbody>
            {produtos.map((p) => (
              <tr key={p.proId} className="border-t border-gray-100">
                <td className="px-4 py-2 text-gray-800">{p.proNome}</td>
                <td className="px-4 py-2 text-gray-600">{p.proEan || "—"}</td>
                <td className="px-4 py-2 text-gray-600">{p.proTipo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
