import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

const PERFIL_ROTULO = {
  ADMINISTRADOR: "Administrador",
  FARMACEUTICO: "Farmacêutico",
  ENFERMEIRO: "Enfermeiro",
};

export default function CadastroUsuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [grupos, setGrupos] = useState([]);
  const [form, setForm] = useState({ usuNome: "", usuEmail: "", usuPerfil: "ENFERMEIRO", senha: "", usuGrupoId: "" });
  const [erro, setErro] = useState("");

  async function carregar() {
    const [u, g] = await Promise.all([api.get("/usuarios"), api.get("/grupos-acesso")]);
    setUsuarios(u.data);
    setGrupos(g.data);
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar (apenas Administrador acessa)."));
  }, []);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/usuarios", {
        ...form,
        usuGrupoId: form.usuGrupoId ? Number(form.usuGrupoId) : null,
      });
      setForm({ usuNome: "", usuEmail: "", usuPerfil: "ENFERMEIRO", senha: "", usuGrupoId: "" });
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar usuário.");
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Usuários</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Usuários</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <input value={form.usuNome} onChange={set("usuNome")} required placeholder="Nome"
               className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input value={form.usuEmail} onChange={set("usuEmail")} required type="email" placeholder="E-mail"
               className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <select value={form.usuPerfil} onChange={set("usuPerfil")}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="ENFERMEIRO">Enfermeiro</option>
          <option value="FARMACEUTICO">Farmacêutico</option>
          <option value="ADMINISTRADOR">Administrador</option>
        </select>
        <input value={form.senha} onChange={set("senha")} required type="password" placeholder="Senha inicial"
               className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <select value={form.usuGrupoId} onChange={set("usuGrupoId")}
                className="col-span-2 rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">Grupo de acesso (opcional)…</option>
          {grupos.map((g) => <option key={g.graId} value={g.graId}>{g.graNome}</option>)}
        </select>
        <button className="col-span-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Adicionar</button>
      </form>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr><th className="px-4 py-2">ID (login)</th><th className="px-4 py-2">Nome</th><th className="px-4 py-2">E-mail</th><th className="px-4 py-2">Perfil</th><th className="px-4 py-2">Ativo</th></tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.usuId} className="border-t border-gray-100">
                <td className="px-4 py-2 font-semibold text-slate-700">{u.usuId}</td>
                <td className="px-4 py-2 text-gray-800">{u.usuNome}</td>
                <td className="px-4 py-2 text-gray-600">{u.usuEmail}</td>
                <td className="px-4 py-2 text-gray-600">{PERFIL_ROTULO[u.usuPerfil] || u.usuPerfil}</td>
                <td className="px-4 py-2">{u.usuAtivo ? "✓" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
