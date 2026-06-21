import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

export default function CadastroFornecedores() {
  const [fornecedores, setFornecedores] = useState([]);
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [erro, setErro] = useState("");

  async function carregar() {
    setFornecedores((await api.get("/fornecedores")).data);
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
  }, []);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/fornecedores", { forNome: nome, forCnpj: cnpj || null });
      setNome(""); setCnpj("");
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar fornecedor.");
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Fornecedores</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Fornecedores</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome / Razão social"
               className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="CNPJ"
               className="w-44 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Adicionar</button>
      </form>

      <div className="space-y-2">
        {fornecedores.map((f) => (
          <div key={f.forId} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
            <span className="font-semibold text-gray-800">{f.forNome}</span>
            <span className="text-sm text-gray-500">{f.forCnpj || "—"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
