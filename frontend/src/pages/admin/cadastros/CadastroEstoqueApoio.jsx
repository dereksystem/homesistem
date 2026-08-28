import { useEffect, useMemo, useState } from "react";
import { Inbox, Pencil, Plus, Power } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, IconBtn, Input, PageHeader, SearchInput, Select, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

// Configuração por tipo de cadastro de apoio do Estoque.
const CFG = {
  unidade: {
    titulo: "Unidades", subtitulo: "Unidades de medida (sigla + descrição)",
    endpoint: "/apoio/unidades", idKey: "uniId", ativoKey: "uniAtivo",
    campos: [
      { k: "uniSigla", label: "Sigla", cls: "w-28", mono: true },
      { k: "uniDescricao", label: "Descrição", cls: "flex-1 min-w-[180px]" },
    ],
  },
  forma: {
    titulo: "Formas farmacêuticas", subtitulo: "Como o medicamento se apresenta",
    endpoint: "/apoio/formas-farmaceuticas", idKey: "ffaId", ativoKey: "ffaAtivo",
    campos: [{ k: "ffaNome", label: "Nome", cls: "flex-1 min-w-[220px]" }],
  },
  fabricante: {
    titulo: "Laboratórios / Fabricantes", subtitulo: "Quem produz o medicamento",
    endpoint: "/apoio/fabricantes", idKey: "fabId", ativoKey: "fabAtivo",
    campos: [{ k: "fabNome", label: "Nome", cls: "flex-1 min-w-[220px]" }],
  },
  grupo: {
    titulo: "Grupos", subtitulo: "Categorias de produto",
    endpoint: "/apoio/grupos", idKey: "gruId", ativoKey: null,
    campos: [{ k: "gruNome", label: "Nome", cls: "flex-1 min-w-[220px]" }],
  },
  subgrupo: {
    titulo: "Sub grupos", subtitulo: "Subcategorias dentro de um grupo",
    endpoint: "/apoio/subgrupos", idKey: "sgrId", ativoKey: null, grupoCampo: "sgrGrupoId",
    campos: [{ k: "sgrNome", label: "Nome", cls: "flex-1 min-w-[200px]" }],
  },
};

export default function CadastroEstoqueApoio({ tipo }) {
  const cfg = CFG[tipo];
  const [itens, setItens] = useState([]);
  const [grupos, setGrupos] = useState([]);
  const [form, setForm] = useState({});
  const [editId, setEditId] = useState(null);
  const [abrir, setAbrir] = useState(false);
  const [busca, setBusca] = useState("");
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  const grupoPorId = useMemo(() => Object.fromEntries(grupos.map((g) => [g.gruId, g.gruNome])), [grupos]);

  async function carregar() {
    try {
      const [r, g] = await Promise.all([
        api.get(cfg.endpoint),
        cfg.grupoCampo ? api.get("/apoio/grupos") : Promise.resolve({ data: [] }),
      ]);
      setItens(r.data);
      setGrupos(g.data);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    setItens([]); setGrupos([]); setForm({}); setEditId(null); setAbrir(false); setBusca(""); setCarregando(true);
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo]);

  function novoForm() {
    const base = {};
    cfg.campos.forEach((c) => (base[c.k] = ""));
    if (cfg.ativoKey) base[cfg.ativoKey] = true;
    if (cfg.grupoCampo) base[cfg.grupoCampo] = "";
    setForm(base); setEditId(null); setAbrir(true); setErro("");
  }
  function editar(item) {
    const base = { ...item };
    if (cfg.grupoCampo) base[cfg.grupoCampo] = String(item[cfg.grupoCampo] ?? "");
    setForm(base); setEditId(item[cfg.idKey]); setAbrir(true); setErro("");
  }

  async function salvar(e) {
    e?.preventDefault();
    const payload = {};
    cfg.campos.forEach((c) => (payload[c.k] = form[c.k]));
    if (cfg.ativoKey) payload[cfg.ativoKey] = form[cfg.ativoKey] ?? true;
    if (cfg.grupoCampo) {
      if (!form[cfg.grupoCampo]) return toast.error("Selecione o grupo.");
      payload[cfg.grupoCampo] = Number(form[cfg.grupoCampo]);
    }
    try {
      if (editId) await api.put(`${cfg.endpoint}/${editId}`, payload);
      else await api.post(cfg.endpoint, payload);
      setAbrir(false); setEditId(null);
      await carregar();
      toast.success("Registro salvo.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Não foi possível salvar.");
    }
  }

  async function alternarAtivo(item) {
    try {
      await api.put(`${cfg.endpoint}/${item[cfg.idKey]}`, { [cfg.ativoKey]: !item[cfg.ativoKey] });
      await carregar();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao alterar status.");
    }
  }

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return itens;
    return itens.filter((it) => cfg.campos.some((c) => String(it[c.k] || "").toLowerCase().includes(q)));
  }, [itens, busca, cfg]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div>
      <PageHeader title={cfg.titulo} subtitle={cfg.subtitulo}>
        <Btn onClick={novoForm}><Plus size={14} strokeWidth={2.2} /> Novo</Btn>
      </PageHeader>

      {abrir && (
        <Card className="mb-3 p-4">
          <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">
            {editId ? "Editar" : "Novo registro"}
          </div>
          <form onSubmit={salvar} className="flex flex-wrap items-end gap-2">
            {cfg.grupoCampo && (
              <div className="min-w-[160px]">
                <Lbl>Grupo</Lbl>
                <Select value={form[cfg.grupoCampo] || ""} onChange={set(cfg.grupoCampo)}>
                  <option value="">Selecione…</option>
                  {grupos.map((g) => <option key={g.gruId} value={g.gruId}>{g.gruNome}</option>)}
                </Select>
              </div>
            )}
            {cfg.campos.map((c) => (
              <div key={c.k} className={c.cls}>
                <Lbl>{c.label}</Lbl>
                <Input value={form[c.k] || ""} onChange={set(c.k)} required className={c.mono ? "mono" : ""} />
              </div>
            ))}
            {cfg.ativoKey && (
              <label className="flex h-[34px] items-center gap-2 text-[12.5px] text-text">
                <input type="checkbox" className="accent-[var(--accent)]"
                       checked={form[cfg.ativoKey] ?? true}
                       onChange={(e) => setForm((f) => ({ ...f, [cfg.ativoKey]: e.target.checked }))} />
                Ativo
              </label>
            )}
            <Btn type="submit">{editId ? "Salvar" : "Adicionar"}</Btn>
            <Btn type="button" variant="ghost" onClick={() => setAbrir(false)}>Cancelar</Btn>
          </form>
        </Card>
      )}

      <div className="mb-3">
        <SearchInput value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar…" />
      </div>

      {carregando ? (
        <SkeletonList rows={5} />
      ) : itens.length === 0 ? (
        <EmptyState Icone={Inbox} titulo={`Nenhum registro em ${cfg.titulo}`}
                    descricao={cfg.subtitulo}>
          <Btn onClick={novoForm}><Plus size={14} strokeWidth={2.2} /> Novo</Btn>
        </EmptyState>
      ) : (
      <Card>
        {filtrados.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
        ) : (
          filtrados.map((it) => (
            <div key={it[cfg.idKey]}
                 className="flex items-center gap-3 border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0 hover:bg-panel2">
              {cfg.grupoCampo && <span className="w-40 truncate text-dim">{grupoPorId[it[cfg.grupoCampo]] || "—"}</span>}
              {cfg.campos.map((c) => (
                <span key={c.k} className={`${c.k === cfg.campos[0].k ? "flex-1 font-semibold text-text" : "flex-1 text-dim"} ${c.mono ? "mono" : ""}`}>
                  {it[c.k]}
                </span>
              ))}
              {cfg.ativoKey && (
                <span>
                  {it[cfg.ativoKey]
                    ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
                    : <Badge cor="var(--dim)" bg="var(--panel3)">INATIVO</Badge>}
                </span>
              )}
              <IconBtn title="Editar" onClick={() => editar(it)}><Pencil size={14} /></IconBtn>
              {cfg.ativoKey && (
                <IconBtn title={it[cfg.ativoKey] ? "Desativar" : "Ativar"} onClick={() => alternarAtivo(it)}>
                  <Power size={14} />
                </IconBtn>
              )}
            </div>
          ))
        )}
      </Card>
      )}
    </div>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
