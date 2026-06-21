import { useEffect, useState } from "react";
import api from "../../../api/client.js";

const ROTULO = {
  painel: "Painel", cadastro: "Cadastro", estoque: "Estoque",
  movimentacao: "Movimentação", relatorios: "Relatórios", configuracoes: "Configurações",
};

export default function ConfigGrupos() {
  const [grupos, setGrupos] = useState([]);
  const [modulosDisp, setModulosDisp] = useState([]);
  const [nome, setNome] = useState("");
  const [selec, setSelec] = useState([]);
  const [erro, setErro] = useState("");

  async function carregar() {
    const [g, m] = await Promise.all([
      api.get("/grupos-acesso"),
      api.get("/grupos-acesso/modulos"),
    ]);
    setGrupos(g.data);
    setModulosDisp(m.data);
  }
  useEffect(() => { carregar().catch(() => setErro("Falha ao carregar.")); }, []);

  function toggle(m) {
    setSelec((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  }

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/grupos-acesso", { graNome: nome, modulos: selec });
      setNome(""); setSelec([]);
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar grupo.");
    }
  }

  async function remover(id) {
    await api.delete(`/grupos-acesso/${id}`);
    await carregar();
  }

  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-gray-800">Grupos de acesso</h1>
      <p className="text-sm text-gray-500">
        Define quais módulos do painel cada grupo enxerga. Vincule o grupo ao usuário no cadastro de usuários.
      </p>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome do grupo"
               className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <div className="flex flex-wrap gap-3">
          {modulosDisp.map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={selec.includes(m)} onChange={() => toggle(m)} />
              {ROTULO[m] || m}
            </label>
          ))}
        </div>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Criar grupo</button>
      </form>

      <div className="space-y-2">
        {grupos.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">Nenhum grupo cadastrado.</p>
        ) : (
          grupos.map((g) => (
            <div key={g.graId} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-semibold text-gray-800">{g.graNome}</p>
                <p className="text-xs text-gray-500">
                  {g.modulos.map((m) => ROTULO[m] || m).join(", ") || "nenhum módulo"}
                </p>
              </div>
              <button onClick={() => remover(g.graId)} className="text-sm text-red-500">remover</button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
