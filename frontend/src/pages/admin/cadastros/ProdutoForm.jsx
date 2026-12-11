import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, ErrorMsg, Input, PageHeader, Select } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";
import ProdutoEstoque from "./ProdutoEstoque.jsx";
import ProdutoPerdas from "./ProdutoPerdas.jsx";
import ProdutoMovimentacao from "./ProdutoMovimentacao.jsx";
import { useParamEstado } from "../../../hooks/useParamEstado.js";

const ABAS = [
  { id: "principal", rotulo: "Principal" },
  { id: "estoque", rotulo: "Estoque do medicamento" },
  { id: "perdas", rotulo: "Perdas" },
  { id: "movimentacao", rotulo: "Movimentação" },
];

const VAZIO = {
  proNome: "", proEan: "", proTipo: "MEDICAMENTO", proAtivo: true,
  proFormaId: "", proConcentracao: "", proUnidadeDosagemId: "",
  proFabricanteId: "", proUnidadeEntradaId: "", proUnidadeSaidaId: "", proFatorEntrada: "",
  proArmazenamento: "", proRefrigerado: false, proGrupoId: "", proSubgrupoId: "",
};

const numOrNull = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

export default function ProdutoForm({ proId, onVoltar }) {
  const [id, setId] = useState(proId);
  // A aba fica na URL: dá para mandar o link já aberto na aba certa.
  const [aba, setAba] = useParamEstado("aba", "principal");
  const [form, setForm] = useState(VAZIO);
  const [principioIds, setPrincipioIds] = useState([]);
  const [ap, setAp] = useState({ unidades: [], formas: [], fabricantes: [], grupos: [], subgrupos: [], principios: [] });
  const [addPri, setAddPri] = useState("");
  const [qa, setQa] = useState(null); // quick-add aberto: chave | null
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  async function carregarApoios() {
    const [u, f, fa, g, s, p] = await Promise.all([
      api.get("/apoio/unidades"), api.get("/apoio/formas-farmaceuticas"),
      api.get("/apoio/fabricantes"), api.get("/apoio/grupos"),
      api.get("/apoio/subgrupos"), api.get("/apoio/principios-ativos"),
    ]);
    setAp({ unidades: u.data, formas: f.data, fabricantes: fa.data, grupos: g.data, subgrupos: s.data, principios: p.data });
  }

  useEffect(() => {
    carregarApoios().catch(() => setErro("Falha ao carregar listas de apoio."));
    if (proId) {
      api.get(`/produtos/${proId}`).then(({ data }) => {
        setForm({
          proNome: data.proNome || "", proEan: data.proEan || "", proTipo: data.proTipo,
          proAtivo: data.proAtivo, proFormaId: data.proFormaId ?? "", proConcentracao: data.proConcentracao || "",
          proUnidadeDosagemId: data.proUnidadeDosagemId ?? "", proFabricanteId: data.proFabricanteId ?? "",
          proUnidadeEntradaId: data.proUnidadeEntradaId ?? "", proUnidadeSaidaId: data.proUnidadeSaidaId ?? data.proUnidadeId ?? "",
          proFatorEntrada: data.proFatorEntrada ?? "", proArmazenamento: data.proArmazenamento || "",
          proRefrigerado: data.proRefrigerado, proGrupoId: data.proGrupoId ?? "", proSubgrupoId: data.proSubgrupoId ?? "",
        });
        setPrincipioIds((data.principios || []).map((x) => x.priId));
      }).catch(() => setErro("Falha ao carregar o produto."));
    }
  }, [proId]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const priPorId = useMemo(() => Object.fromEntries(ap.principios.map((p) => [p.priId, p.priNome])), [ap.principios]);
  const subgruposDoGrupo = useMemo(
    () => ap.subgrupos.filter((s) => !form.proGrupoId || s.sgrGrupoId === Number(form.proGrupoId)),
    [ap.subgrupos, form.proGrupoId]
  );

  function addPrincipio(pid) {
    if (!pid) return;
    setPrincipioIds((arr) => (arr.includes(Number(pid)) ? arr : [...arr, Number(pid)]));
    setAddPri("");
  }

  // --- Cadastros rápidos ---
  async function quickAdd(chave, payload, endpoint, idKey, onNovo) {
    setErro("");
    try {
      const { data } = await api.post(endpoint, payload);
      await carregarApoios();
      onNovo(data[idKey]);
      setQa(null);
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao cadastrar.");
    }
  }

  async function salvar(e) {
    e?.preventDefault();
    setErro("");
    if (!form.proNome.trim()) { setAba("principal"); return setErro("Informe o nome comercial."); }
    const unidadeBase = numOrNull(form.proUnidadeSaidaId) || numOrNull(form.proUnidadeDosagemId) || ap.unidades[0]?.uniId;
    if (!unidadeBase) { setAba("principal"); return setErro("Cadastre/selecione ao menos uma unidade (dispensação)."); }
    const payload = {
      proNome: form.proNome, proEan: form.proEan || null, proTipo: form.proTipo, proAtivo: form.proAtivo,
      proUnidadeId: unidadeBase,
      proFormaId: numOrNull(form.proFormaId), proConcentracao: form.proConcentracao || null,
      proUnidadeDosagemId: numOrNull(form.proUnidadeDosagemId), proFabricanteId: numOrNull(form.proFabricanteId),
      proUnidadeEntradaId: numOrNull(form.proUnidadeEntradaId), proUnidadeSaidaId: numOrNull(form.proUnidadeSaidaId),
      proFatorEntrada: form.proFatorEntrada === "" ? null : Number(form.proFatorEntrada),
      proArmazenamento: form.proArmazenamento || null, proRefrigerado: !!form.proRefrigerado,
      proGrupoId: numOrNull(form.proGrupoId), proSubgrupoId: numOrNull(form.proSubgrupoId),
      principio_ids: principioIds,
    };
    setSalvando(true);
    try {
      if (id) await api.put(`/produtos/${id}`, payload);
      else { const { data } = await api.post("/produtos", payload); setId(data.proId); }
      toast.success("Produto salvo.");
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <button onClick={onVoltar} className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-dim hover:text-text">
        <ArrowLeft size={15} /> Voltar para a lista
      </button>

      <PageHeader title={id ? "Editar produto" : "Novo produto"} subtitle={form.proNome || "Cadastro de produto / medicamento"}>
        <Btn onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</Btn>
      </PageHeader>

      <ErrorMsg>{erro}</ErrorMsg>

      <div className="mb-4 flex items-center gap-0.5 overflow-x-auto border-b border-border">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)}
                  className={`-mb-px whitespace-nowrap px-3.5 py-2 text-[12.5px] font-semibold transition ${
                    aba === a.id ? "border-b-2 border-accent text-accent" : "text-dim hover:text-text"}`}>
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba === "estoque" ? (
        id
          ? <ProdutoEstoque proId={id} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o produto na aba Principal para ver o estoque.</Card>
      ) : aba === "perdas" ? (
        id
          ? <ProdutoPerdas proId={id} produtoNome={form.proNome} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o produto na aba Principal para ver as perdas.</Card>
      ) : aba === "movimentacao" ? (
        id
          ? <ProdutoMovimentacao proId={id} produtoNome={form.proNome} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o produto na aba Principal para ver as movimentações.</Card>
      ) : aba !== "principal" ? (
        <Card className="p-6 text-center text-[12.5px] text-dim">
          {id ? "Esta aba entra na próxima fase." : "Salve o produto na aba Principal para habilitar esta aba."}
        </Card>
      ) : (
        <form onSubmit={salvar} className="space-y-3.5">
          {/* Identificação */}
          <Card className="p-4">
            <Sec>Identificação</Sec>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Lbl>Nome comercial</Lbl><Input value={form.proNome} onChange={set("proNome")} required placeholder="ex.: Novalgina" /></div>
              <div><Lbl>Tipo</Lbl><Select value={form.proTipo} onChange={set("proTipo")}><option value="MEDICAMENTO">Medicamento</option><option value="MATERIAL">Material</option></Select></div>
              <div><Lbl>Código de barras (EAN)</Lbl><Input value={form.proEan} onChange={set("proEan")} placeholder="opcional" className="mono" /></div>
            </div>
            <label className="mt-3 flex items-center gap-2 text-[12.5px] text-text">
              <input type="checkbox" className="accent-[var(--accent)]" checked={form.proAtivo} onChange={(e) => setForm((f) => ({ ...f, proAtivo: e.target.checked }))} />
              Medicamento ativo
            </label>
          </Card>

          {/* Princípios ativos */}
          <Card className="p-4">
            <Sec>Princípios ativos</Sec>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {principioIds.length === 0 && <span className="text-[12px] text-faint">Nenhum princípio adicionado.</span>}
              {principioIds.map((pid) => (
                <span key={pid} className="flex items-center gap-1 rounded-[6px] bg-mint px-2 py-1 text-[11.5px] font-semibold text-accent">
                  {priPorId[pid] || `#${pid}`}
                  <button type="button" onClick={() => setPrincipioIds((a) => a.filter((x) => x !== pid))} aria-label="Remover princípio ativo" className="text-accent/70 hover:text-danger"><X size={12} /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Select className="flex-1" value={addPri} onChange={(e) => addPrincipio(e.target.value)}>
                <option value="">Adicionar princípio ativo…</option>
                {ap.principios.filter((p) => !principioIds.includes(p.priId)).map((p) => <option key={p.priId} value={p.priId}>{p.priNome}</option>)}
              </Select>
              <QuickAddBtn aberto={qa === "principio"} onToggle={() => setQa(qa === "principio" ? null : "principio")} />
            </div>
            {qa === "principio" && (
              <QuickAddInline campos={[{ k: "nome", ph: "Nome do princípio ativo" }]}
                onSalvar={(v) => quickAdd("principio", { priNome: v.nome }, "/apoio/principios-ativos", "priId", (nid) => addPrincipio(nid))}
                onCancel={() => setQa(null)} />
            )}
          </Card>

          {/* Apresentação */}
          <Card className="p-4">
            <Sec>Apresentação</Sec>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Lbl>Forma farmacêutica</Lbl>
                <div className="flex gap-2">
                  <Select className="flex-1" value={form.proFormaId} onChange={set("proFormaId")}>
                    <option value="">Selecione…</option>
                    {ap.formas.map((f) => <option key={f.ffaId} value={f.ffaId}>{f.ffaNome}</option>)}
                  </Select>
                  <QuickAddBtn aberto={qa === "forma"} onToggle={() => setQa(qa === "forma" ? null : "forma")} />
                </div>
                {qa === "forma" && <QuickAddInline campos={[{ k: "nome", ph: "Nome da forma" }]}
                  onSalvar={(v) => quickAdd("forma", { ffaNome: v.nome }, "/apoio/formas-farmaceuticas", "ffaId", (nid) => setForm((f) => ({ ...f, proFormaId: String(nid) })))}
                  onCancel={() => setQa(null)} />}
              </div>
              <div><Lbl>Concentração / Dosagem</Lbl><Input value={form.proConcentracao} onChange={set("proConcentracao")} placeholder="ex.: 500 mg" /></div>
              <div>
                <Lbl>Unidade da dosagem</Lbl>
                <div className="flex gap-2">
                  <Select className="flex-1" value={form.proUnidadeDosagemId} onChange={set("proUnidadeDosagemId")}>
                    <option value="">Selecione…</option>
                    {ap.unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla}</option>)}
                  </Select>
                  <QuickAddBtn aberto={qa === "uniDose"} onToggle={() => setQa(qa === "uniDose" ? null : "uniDose")} />
                </div>
                {qa === "uniDose" && <QuickAddInline campos={[{ k: "sigla", ph: "Sigla" }, { k: "descricao", ph: "Descrição" }]}
                  onSalvar={(v) => quickAdd("uni", { uniSigla: v.sigla, uniDescricao: v.descricao || v.sigla }, "/apoio/unidades", "uniId", (nid) => setForm((f) => ({ ...f, proUnidadeDosagemId: String(nid) })))}
                  onCancel={() => setQa(null)} />}
              </div>
            </div>
          </Card>

          {/* Fabricante + unidades de medida */}
          <Card className="p-4">
            <Sec>Fabricante e unidades de medida</Sec>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Lbl>Laboratório / Fabricante</Lbl>
                <div className="flex gap-2">
                  <Select className="flex-1" value={form.proFabricanteId} onChange={set("proFabricanteId")}>
                    <option value="">Selecione…</option>
                    {ap.fabricantes.map((f) => <option key={f.fabId} value={f.fabId}>{f.fabNome}</option>)}
                  </Select>
                  <QuickAddBtn aberto={qa === "fab"} onToggle={() => setQa(qa === "fab" ? null : "fab")} />
                </div>
                {qa === "fab" && <QuickAddInline campos={[{ k: "nome", ph: "Nome do fabricante" }]}
                  onSalvar={(v) => quickAdd("fab", { fabNome: v.nome }, "/apoio/fabricantes", "fabId", (nid) => setForm((f) => ({ ...f, proFabricanteId: String(nid) })))}
                  onCancel={() => setQa(null)} />}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><Lbl>Un. entrada</Lbl><Select value={form.proUnidadeEntradaId} onChange={set("proUnidadeEntradaId")}><option value="">—</option>{ap.unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla}</option>)}</Select></div>
                <div><Lbl>Un. saída</Lbl><Select value={form.proUnidadeSaidaId} onChange={set("proUnidadeSaidaId")}><option value="">—</option>{ap.unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla}</option>)}</Select></div>
                <div><Lbl>Fator</Lbl><Input type="number" min="0" step="0.001" value={form.proFatorEntrada} onChange={set("proFatorEntrada")} placeholder="ex.: 30" /></div>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-faint">Ex.: compra em <b>Caixa</b> (entrada) e dispensa em <b>Comprimido</b> (saída), fator <b>30</b>. A unidade de saída é a base do estoque.</p>
          </Card>

          {/* Armazenamento */}
          <Card className="p-4">
            <Sec>Armazenamento</Sec>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><Lbl>Condições de armazenamento</Lbl><Input value={form.proArmazenamento} onChange={set("proArmazenamento")} placeholder="ex.: local seco, ao abrigo de luz" /></div>
              <label className="flex h-[34px] items-end gap-2 pb-1 text-[12.5px] text-text sm:self-end">
                <input type="checkbox" className="accent-[var(--accent)]" checked={form.proRefrigerado} onChange={(e) => setForm((f) => ({ ...f, proRefrigerado: e.target.checked }))} />
                Refrigerado (2–8°C) / termolábil
              </label>
            </div>
            {form.proRefrigerado && <div className="mt-2"><Badge cor="#0ea5e9" bg="color-mix(in srgb, #0ea5e9 14%, transparent)">REQUER GELADEIRA</Badge></div>}
          </Card>

          {/* Classificação */}
          <Card className="p-4">
            <Sec>Classificação</Sec>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Lbl>Grupo</Lbl>
                <div className="flex gap-2">
                  <Select className="flex-1" value={form.proGrupoId} onChange={(e) => setForm((f) => ({ ...f, proGrupoId: e.target.value, proSubgrupoId: "" }))}>
                    <option value="">Selecione…</option>
                    {ap.grupos.map((g) => <option key={g.gruId} value={g.gruId}>{g.gruNome}</option>)}
                  </Select>
                  <QuickAddBtn aberto={qa === "grupo"} onToggle={() => setQa(qa === "grupo" ? null : "grupo")} />
                </div>
                {qa === "grupo" && <QuickAddInline campos={[{ k: "nome", ph: "Nome do grupo" }]}
                  onSalvar={(v) => quickAdd("grupo", { gruNome: v.nome }, "/apoio/grupos", "gruId", (nid) => setForm((f) => ({ ...f, proGrupoId: String(nid) })))}
                  onCancel={() => setQa(null)} />}
              </div>
              <div>
                <Lbl>Sub grupo</Lbl>
                <div className="flex gap-2">
                  <Select className="flex-1" value={form.proSubgrupoId} onChange={set("proSubgrupoId")} disabled={!form.proGrupoId}>
                    <option value="">{form.proGrupoId ? "Selecione…" : "escolha o grupo antes"}</option>
                    {subgruposDoGrupo.map((s) => <option key={s.sgrId} value={s.sgrId}>{s.sgrNome}</option>)}
                  </Select>
                  <QuickAddBtn aberto={qa === "subgrupo"} onToggle={() => form.proGrupoId && setQa(qa === "subgrupo" ? null : "subgrupo")} />
                </div>
                {qa === "subgrupo" && form.proGrupoId && <QuickAddInline campos={[{ k: "nome", ph: "Nome do sub grupo" }]}
                  onSalvar={(v) => quickAdd("subgrupo", { sgrNome: v.nome, sgrGrupoId: Number(form.proGrupoId) }, "/apoio/subgrupos", "sgrId", (nid) => setForm((f) => ({ ...f, proSubgrupoId: String(nid) })))}
                  onCancel={() => setQa(null)} />}
              </div>
            </div>
          </Card>

          <div className="flex gap-2">
            <Btn type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar produto"}</Btn>
            <Btn type="button" variant="ghost" onClick={onVoltar}>Cancelar</Btn>
          </div>
        </form>
      )}
    </div>
  );
}

function QuickAddBtn({ aberto, onToggle }) {
  return (
    <Btn type="button" variant="ghost" onClick={onToggle} title="Cadastrar novo">
      <Plus size={14} strokeWidth={2.2} className="transition" style={{ transform: aberto ? "rotate(45deg)" : "none" }} />
    </Btn>
  );
}

function QuickAddInline({ campos, onSalvar, onCancel }) {
  const [vals, setVals] = useState({});
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel2 p-2.5">
      {campos.map((c) => (
        <Input key={c.k} className="w-40 flex-1" placeholder={c.ph} value={vals[c.k] || ""}
               onChange={(e) => setVals((v) => ({ ...v, [c.k]: e.target.value }))} />
      ))}
      <Btn type="button" onClick={() => onSalvar(vals)}>Salvar</Btn>
      <Btn type="button" variant="ghost" onClick={onCancel}>Cancelar</Btn>
    </div>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
const Sec = ({ children }) => (
  <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">{children}</div>
);
