import { useEffect, useMemo, useState } from "react";
import api from "../../../api/client.js";
import { Btn, Card, PageHeader } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

export default function CadastroApoio() {
  const [dados, setDados] = useState({ unidades: [], fabricantes: [], grupos: [], subgrupos: [] });
  const toast = useToast();

  async function carregar() {
    const [u, f, g, s] = await Promise.all([
      api.get("/apoio/unidades"), api.get("/apoio/fabricantes"),
      api.get("/apoio/grupos"), api.get("/apoio/subgrupos"),
    ]);
    setDados({ unidades: u.data, fabricantes: f.data, grupos: g.data, subgrupos: s.data });
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grupoPorId = useMemo(
    () => Object.fromEntries(dados.grupos.map((g) => [g.gruId, g.gruNome])),
    [dados.grupos]
  );

  return (
    <div>
      <PageHeader title="Unidades e grupos" subtitle="Tabelas de apoio para o cadastro de produtos" />

      <div className="grid gap-3.5 md:grid-cols-2">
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
  const toast = useToast();

  async function criar(e) {
    e.preventDefault();
    try {
      await onCriar(form);
      setForm({});
      toast.success("Registro adicionado.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao salvar.");
    }
  }

  const inputCls =
    "h-9 w-full rounded-lg border border-border bg-panel px-2.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-accent";

  return (
    <Card className="p-4">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-faint">{titulo}</p>
      <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto text-[12.5px] text-dim">
        {itens.length === 0 ? <li className="text-faint">Vazio</li> :
          itens.map((it, i) => <li key={i} className="rounded bg-panel2 px-2 py-1">{render(it)}</li>)}
      </ul>
      <form onSubmit={criar} className="space-y-2">
        {selectCampo && (
          <select required value={form[selectCampo.chave] || ""}
                  onChange={(e) => setForm((f) => ({ ...f, [selectCampo.chave]: e.target.value }))}
                  className={inputCls}>
            <option value="">{selectCampo.rotulo}…</option>
            {selectCampo.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        )}
        {campos.map(([chave, rotulo]) => (
          <input key={chave} required placeholder={rotulo} value={form[chave] || ""}
                 onChange={(e) => setForm((f) => ({ ...f, [chave]: e.target.value }))}
                 className={inputCls} />
        ))}
        <Btn type="submit" className="w-full">Adicionar</Btn>
      </form>
    </Card>
  );
}
