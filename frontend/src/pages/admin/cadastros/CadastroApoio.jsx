import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../api/client.js";

export default function CadastroApoio() {
  const [dados, setDados] = useState({ unidades: [], fabricantes: [], grupos: [], subgrupos: [] });
  const [erro, setErro] = useState("");

  async function carregar() {
    const [u, f, g, s] = await Promise.all([
      api.get("/apoio/unidades"), api.get("/apoio/fabricantes"),
      api.get("/apoio/grupos"), api.get("/apoio/subgrupos"),
    ]);
    setDados({ unidades: u.data, fabricantes: f.data, grupos: g.data, subgrupos: s.data });
  }
  useEffect(() => { carregar().catch(() => setErro("Falha ao carregar.")); }, []);

  const grupoPorId = useMemo(
    () => Object.fromEntries(dados.grupos.map((g) => [g.gruId, g.gruNome])),
    [dados.grupos]
  );

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/cadastros" className="hover:underline">Cadastros</Link> / <span>Unidades, marcas e grupos</span>
      </div>
      <h1 className="text-2xl font-bold text-gray-800">Tabelas de apoio</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="grid gap-6 md:grid-cols-2">
        <Bloco titulo="Unidades" itens={dados.unidades}
          render={(u) => `${u.uniSigla} — ${u.uniDescricao}`}
          campos={[["uniSigla", "Sigla"], ["uniDescricao", "Descrição"]]}
          onCriar={(v) => api.post("/apoio/unidades", v).then(carregar)} />

        <Bloco titulo="Fabricantes / Marcas" itens={dados.fabricantes}
          render={(f) => f.fabNome}
          campos={[["fabNome", "Nome"]]}
          onCriar={(v) => api.post("/apoio/fabricantes", v).then(carregar)} />

        <Bloco titulo="Grupos" itens={dados.grupos}
          render={(g) => g.gruNome}
          campos={[["gruNome", "Nome"]]}
          onCriar={(v) => api.post("/apoio/grupos", v).then(carregar)} />

        <Bloco titulo="Subgrupos" itens={dados.subgrupos}
          render={(s) => `${s.sgrNome} (${grupoPorId[s.sgrGrupoId] || "?"})`}
          campos={[["sgrNome", "Nome"]]}
          selectCampo={{ chave: "sgrGrupoId", rotulo: "Grupo", opcoes: dados.grupos.map((g) => ({ valor: g.gruId, texto: g.gruNome })) }}
          onCriar={(v) => api.post("/apoio/subgrupos", { ...v, sgrGrupoId: Number(v.sgrGrupoId) }).then(carregar)} />
      </div>
    </div>
  );
}

function Bloco({ titulo, itens, render, campos, selectCampo, onCriar }) {
  const [form, setForm] = useState({});
  const [erro, setErro] = useState("");

  async function criar(e) {
    e.preventDefault();
    setErro("");
    try {
      await onCriar(form);
      setForm({});
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Falha ao salvar.");
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="mb-2 font-semibold text-gray-700">{titulo}</p>
      {erro && <p className="mb-2 text-sm text-red-700">{erro}</p>}
      <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto text-sm text-gray-600">
        {itens.length === 0 ? <li className="text-gray-400">Vazio</li> :
          itens.map((it, i) => <li key={i} className="rounded bg-gray-50 px-2 py-1">{render(it)}</li>)}
      </ul>
      <form onSubmit={criar} className="space-y-2">
        {selectCampo && (
          <select required value={form[selectCampo.chave] || ""}
                  onChange={(e) => setForm((f) => ({ ...f, [selectCampo.chave]: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm">
            <option value="">{selectCampo.rotulo}…</option>
            {selectCampo.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        )}
        {campos.map(([chave, rotulo]) => (
          <input key={chave} required placeholder={rotulo} value={form[chave] || ""}
                 onChange={(e) => setForm((f) => ({ ...f, [chave]: e.target.value }))}
                 className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm" />
        ))}
        <button className="w-full rounded-lg bg-brand-600 py-1.5 text-sm font-semibold text-white">Adicionar</button>
      </form>
    </div>
  );
}
