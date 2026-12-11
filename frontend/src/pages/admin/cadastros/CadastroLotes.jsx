import { useEffect, useMemo, useState } from "react";
import { Boxes, Plus } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, Input, PageHeader, SearchInput, Select, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const HOJE = new Date();
const diasAte = (validade) => Math.ceil((new Date(validade + "T00:00:00") - HOJE) / 86400000);
const fmt = (validade) => new Date(validade + "T00:00:00").toLocaleDateString("pt-BR");

// Classifica o lote pela validade: vencido / a vencer (≤30d) / no prazo.
function statusValidade(validade) {
  const d = diasAte(validade);
  if (d < 0) return { chave: "vencido", label: "VENCIDO", cor: "var(--danger)", bg: "var(--danger-bg)" };
  if (d <= 30) return { chave: "avencer", label: `${d}D`, cor: "var(--warn)", bg: "var(--warn-bg)" };
  return { chave: "ok", label: "NO PRAZO", cor: "var(--ok)", bg: "color-mix(in srgb, var(--ok) 14%, transparent)" };
}

export default function CadastroLotes() {
  const [lotes, setLotes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [busca, setBusca] = useState("");
  const [abrirForm, setAbrirForm] = useState(false);
  const [form, setForm] = useState({ lotProdutoId: "", lotNumero: "", lotValidade: "" });
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  async function carregar() {
    try {
      const [l, p] = await Promise.all([api.get("/lotes"), api.get("/produtos")]);
      setLotes(l.data);
      setProdutos(p.data);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function criar(e) {
    e.preventDefault();
    try {
      await api.post("/lotes", {
        lotProdutoId: Number(form.lotProdutoId),
        lotNumero: form.lotNumero,
        lotValidade: form.lotValidade,
      });
      setForm({ lotProdutoId: "", lotNumero: "", lotValidade: "" });
      setAbrirForm(false);
      await carregar();
      toast.success("Lote adicionado.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao criar lote.");
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return lotes;
    return lotes.filter(
      (l) => l.lotNumero.toLowerCase().includes(q) ||
        (prodPorId[l.lotProdutoId] || "").toLowerCase().includes(q)
    );
  }, [lotes, busca, prodPorId]);

  const resumo = useMemo(() => {
    let vencidos = 0, avencer = 0, ok = 0;
    for (const l of lotes) {
      const s = statusValidade(l.lotValidade).chave;
      if (s === "vencido") vencidos++; else if (s === "avencer") avencer++; else ok++;
    }
    return { vencidos, avencer, ok };
  }, [lotes]);

  return (
    <div>
      <PageHeader title="Lotes" subtitle="Rastreabilidade e controle de validade (FEFO)">
        <Btn onClick={() => setAbrirForm((v) => !v)}>
          <Plus size={14} strokeWidth={2.2} /> Novo lote
        </Btn>
      </PageHeader>

      {abrirForm && (
        <Card className="mb-3 p-4">
          <form onSubmit={criar} className="flex flex-wrap items-center gap-2">
            <Select className="min-w-[200px] flex-1" required value={form.lotProdutoId} onChange={set("lotProdutoId")}>
              <option value="">Produto…</option>
              {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
            </Select>
            <Input className="w-36" required value={form.lotNumero} onChange={set("lotNumero")} placeholder="Nº do lote" />
            <Input className="w-44" required type="date" value={form.lotValidade} onChange={set("lotValidade")} />
            <Btn type="submit">Adicionar</Btn>
            <Btn type="button" variant="ghost" onClick={() => setAbrirForm(false)}>Cancelar</Btn>
          </form>
        </Card>
      )}

      <div className="mb-3">
        <SearchInput value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por lote ou produto…" />
      </div>

      {carregando ? (
        <div className="mb-3.5"><SkeletonList rows={6} /></div>
      ) : lotes.length === 0 ? (
        <div className="mb-3.5">
          <EmptyState Icone={Boxes} titulo="Nenhum lote cadastrado"
                      descricao="Cadastre lotes com número e validade para rastreabilidade e controle FEFO.">
            <Btn onClick={() => setAbrirForm(true)}><Plus size={14} strokeWidth={2.2} /> Novo lote</Btn>
          </EmptyState>
        </div>
      ) : (
      <>
      {/* Mobile: cartões empilhados */}
      <div className="mb-3.5 space-y-2 sm:hidden">
        {filtrados.length === 0 ? (
          <p className="px-1 py-3 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
        ) : filtrados.map((l) => {
          const s = statusValidade(l.lotValidade);
          return (
            <div key={l.lotId} className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-panel p-3 shadow-token">
              <div className="min-w-0">
                <div className="truncate font-semibold text-text">{prodPorId[l.lotProdutoId] || `Produto ${l.lotProdutoId}`}</div>
                <div className="text-[11.5px] text-dim">Lote <span className="mono">{l.lotNumero}</span> · <span className="mono" style={{ color: s.cor }}>{fmt(l.lotValidade)}</span></div>
              </div>
              <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
            </div>
          );
        })}
      </div>

      {/* Desktop: tabela */}
      <Card className="mb-3.5 hidden sm:block">
        <div className="grid grid-cols-[1fr_120px_120px_100px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Produto</span><span>Lote</span><span className="text-right">Validade</span><span className="text-right">Status</span>
        </div>
        {filtrados.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
        ) : (
          filtrados.map((l) => {
            const s = statusValidade(l.lotValidade);
            return (
              <div key={l.lotId}
                   className="grid grid-cols-[1fr_120px_120px_100px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0 hover:bg-panel2">
                <span className="font-semibold text-text">{prodPorId[l.lotProdutoId] || `Produto ${l.lotProdutoId}`}</span>
                <span className="mono font-semibold text-dim">{l.lotNumero}</span>
                <span className="mono text-right" style={{ color: s.cor }}>{fmt(l.lotValidade)}</span>
                <span className="text-right"><Badge cor={s.cor} bg={s.bg}>{s.label}</Badge></span>
              </div>
            );
          })
        )}
      </Card>
      </>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <ResumoCard valor={resumo.vencidos} label="Vencidos" cor="var(--danger)" bg="var(--danger-bg)" />
        <ResumoCard valor={resumo.avencer} label="Vence em 30 dias" cor="var(--warn)" bg="var(--warn-bg)" />
        <ResumoCard valor={resumo.ok} label="Dentro do prazo" cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)" />
      </div>
    </div>
  );
}

function ResumoCard({ valor, label, cor, bg }) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className="grid h-[38px] w-[38px] place-items-center rounded-[10px] num text-base font-extrabold"
            style={{ color: cor, background: bg }}>
        {valor}
      </span>
      <span className="text-[12.5px] font-medium text-dim">{label}</span>
    </Card>
  );
}
