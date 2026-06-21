import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

export default function CadastroPacientes() {
  const [pacientes, setPacientes] = useState([]);
  const [enfermeiros, setEnfermeiros] = useState([]);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [expandido, setExpandido] = useState(null);
  const [erro, setErro] = useState("");

  async function carregar() {
    const [p, u] = await Promise.all([api.get("/pacientes"), api.get("/usuarios")]);
    setPacientes(p.data);
    setEnfermeiros(u.data.filter((x) => x.usuPerfil === "ENFERMEIRO"));
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
  }, []);

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/pacientes", { pacNome: nome, pacDocumento: documento || null });
      setNome(""); setDocumento("");
      await carregar();
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao criar paciente.");
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Pacientes</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Pacientes</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <form onSubmit={criar} className="flex flex-wrap gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome do paciente"
               className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Documento"
               className="w-40 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Adicionar</button>
      </form>

      <div className="space-y-2">
        {pacientes.map((p) => (
          <div key={p.pacId} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-gray-800">{p.pacNome}</p>
                {p.pacDocumento && <p className="text-xs text-gray-500">{p.pacDocumento}</p>}
              </div>
              <button
                onClick={() => setExpandido(expandido === p.pacId ? null : p.pacId)}
                className="text-sm font-semibold text-brand-600"
              >
                {expandido === p.pacId ? "Fechar" : "Enfermeiros"}
              </button>
            </div>
            {expandido === p.pacId && (
              <Tecnicos paciente={p} enfermeiros={enfermeiros} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Tecnicos({ paciente, enfermeiros }) {
  const [vinculos, setVinculos] = useState([]);
  const [usuarioId, setUsuarioId] = useState("");
  const [erro, setErro] = useState("");

  const nomePorId = useMemo(
    () => Object.fromEntries(enfermeiros.map((e) => [e.usuId, e.usuNome])),
    [enfermeiros]
  );

  async function carregar() {
    const r = await api.get(`/pacientes/${paciente.pacId}/tecnicos`);
    setVinculos(r.data);
  }
  useEffect(() => {
    carregar().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function vincular() {
    setErro("");
    if (!usuarioId) return;
    try {
      await api.post(`/pacientes/${paciente.pacId}/tecnicos`, { usuario_id: Number(usuarioId) });
      setUsuarioId("");
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao vincular.");
    }
  }

  async function remover(uid) {
    await api.delete(`/pacientes/${paciente.pacId}/tecnicos/${uid}`);
    await carregar();
  }

  return (
    <div className="mt-3 border-t border-gray-100 pt-3">
      <p className="mb-2 text-xs font-semibold uppercase text-gray-400">Enfermeiros vinculados</p>
      {erro && <p className="mb-2 text-sm text-red-700">{erro}</p>}
      {vinculos.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhum enfermeiro vinculado.</p>
      ) : (
        <ul className="mb-3 space-y-1">
          {vinculos.map((v) => (
            <li key={v.ptcId} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span>{nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}</span>
              <button onClick={() => remover(v.ptcUsuarioId)} className="text-red-500">remover</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}
                className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-sm">
          <option value="">Vincular enfermeiro…</option>
          {enfermeiros.map((e) => <option key={e.usuId} value={e.usuId}>{e.usuNome}</option>)}
        </select>
        <button onClick={vincular} className="rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white">Vincular</button>
      </div>
    </div>
  );
}
