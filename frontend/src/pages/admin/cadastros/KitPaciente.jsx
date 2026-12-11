import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Package, Plus, Send, Power, Trash2, X } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, Input, Select, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const PRESETS = [
  { dias: 7, rotulo: "Semanal (7 dias)" },
  { dias: 14, rotulo: "Quinzenal (14 dias)" },
  { dias: 30, rotulo: "Mensal (30 dias)" },
];
const fmtDia = (s) => (s ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "—");
const rotuloPeriodo = (d) => ({ 7: "Semanal", 14: "Quinzenal", 30: "Mensal" }[d] || `A cada ${d} dias`);

const FORM_VAZIO = { nome: "", intervalo: 7, dataInicio: "", ativo: true, itens: [] };

export default function KitPaciente({ pacId }) {
  const [kits, setKits] = useState(null);
  const [produtos, setProdutos] = useState([]);
  const [form, setForm] = useState(null); // null = formulário fechado
  const [editId, setEditId] = useState(null);
  const [addProd, setAddProd] = useState("");
  const [addQtd, setAddQtd] = useState("");
  const toast = useToast();

  const prodPorId = useMemo(() => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])), [produtos]);
  const usaPreset = form && PRESETS.some((p) => p.dias === Number(form.intervalo));

  async function carregar() {
    const [k, p] = await Promise.all([
      api.get("/kits", { params: { paciente_id: pacId } }),
      api.get("/produtos"),
    ]);
    setKits(k.data);
    setProdutos(p.data);
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar os kits."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacId]);

  function novo() {
    setForm({ ...FORM_VAZIO, dataInicio: new Date().toISOString().slice(0, 10) });
    setEditId(null);
  }
  function editar(k) {
    setForm({
      nome: k.kitNome, intervalo: k.kitIntervaloDias, dataInicio: k.kitProximaData,
      ativo: k.kitAtivo, itens: k.itens.map((i) => ({ produto_id: i.produtoId, quantidade: i.quantidade })),
    });
    setEditId(k.kitId);
  }

  function addItem() {
    if (!addProd || !addQtd || Number(addQtd) <= 0) return;
    const pid = Number(addProd);
    setForm((f) => {
      const existe = f.itens.find((i) => i.produto_id === pid);
      const itens = existe
        ? f.itens.map((i) => (i.produto_id === pid ? { ...i, quantidade: Number(addQtd) } : i))
        : [...f.itens, { produto_id: pid, quantidade: Number(addQtd) }];
      return { ...f, itens };
    });
    setAddProd(""); setAddQtd("");
  }
  const removeItem = (pid) => setForm((f) => ({ ...f, itens: f.itens.filter((i) => i.produto_id !== pid) }));

  async function salvar() {
    if (!form.nome.trim()) return toast.error("Dê um nome ao kit (ex.: Kit semanal).");
    if (Number(form.intervalo) <= 0) return toast.error("Informe um período válido (dias).");
    if (form.itens.length === 0) return toast.error("Adicione ao menos um item ao kit.");
    const payload = {
      nome: form.nome.trim(), intervalo_dias: Number(form.intervalo),
      ativo: form.ativo, itens: form.itens,
    };
    try {
      if (editId) {
        await api.put(`/kits/${editId}`, payload);
      } else {
        await api.post("/kits", { ...payload, paciente_id: pacId, data_inicio: form.dataInicio || null });
      }
      setForm(null); setEditId(null);
      await carregar();
      toast.success("Kit salvo.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível salvar o kit.");
    }
  }

  async function gerarAgora(k) {
    try {
      const { data } = await api.post(`/kits/${k.kitId}/gerar`);
      await carregar();
      toast.success(`Requisição #${data.reqId} gerada. Próximo envio em ${fmtDia(data.proximaData)}.`);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível gerar a requisição (o paciente tem Casa cadastrada?).");
    }
  }
  async function alternarAtivo(k) {
    try { await api.put(`/kits/${k.kitId}`, { ativo: !k.kitAtivo }); await carregar(); }
    catch (e) { toast.error(e.response?.data?.detail || "Falha ao alterar."); }
  }
  async function excluir(k) {
    if (!window.confirm(`Excluir o kit "${k.kitNome}"?`)) return;
    try { await api.delete(`/kits/${k.kitId}`); await carregar(); toast.success("Kit excluído."); }
    catch (e) { toast.error(e.response?.data?.detail || "Falha ao excluir."); }
  }

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-dim">
          Kits são enviados periodicamente ao paciente. Cada kit gera uma <b className="text-text">requisição
          automática</b> (na farmácia, para separação) a cada período definido.
        </p>
        {!form && <Btn onClick={novo}><Plus size={14} strokeWidth={2.2} /> Novo kit</Btn>}
      </div>

      {/* Formulário de kit */}
      {form && (
        <Card className="p-4">
          <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">{editId ? "Editar kit" : "Novo kit"}</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Lbl>Nome do kit</Lbl><Input value={form.nome} onChange={setF("nome")} placeholder="ex.: Kit de curativos semanal" /></div>
            <div>
              <Lbl>Período de envio</Lbl>
              <Select value={usaPreset ? form.intervalo : "custom"} onChange={(e) => {
                const v = e.target.value;
                setForm((f) => ({ ...f, intervalo: v === "custom" ? (usaPreset ? 1 : f.intervalo) : Number(v) }));
              }}>
                {PRESETS.map((p) => <option key={p.dias} value={p.dias}>{p.rotulo}</option>)}
                <option value="custom">Personalizado…</option>
              </Select>
              {!usaPreset && (
                <div className="mt-2 flex items-center gap-2">
                  <Input type="number" min="1" value={form.intervalo} onChange={setF("intervalo")} className="w-24" />
                  <span className="text-[12px] text-dim">dias</span>
                </div>
              )}
            </div>
            {!editId && (
              <div><Lbl>Primeiro envio</Lbl><Input type="date" value={form.dataInicio} onChange={setF("dataInicio")} /></div>
            )}
          </div>

          {/* Itens do kit */}
          <div className="mt-4 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Itens do kit</div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <Lbl>Produto</Lbl>
              <Select value={addProd} onChange={(e) => setAddProd(e.target.value)}>
                <option value="">Selecione…</option>
                {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
              </Select>
            </div>
            <div className="w-28"><Lbl>Quantidade</Lbl><Input type="number" min="0" step="0.001" value={addQtd} onChange={(e) => setAddQtd(e.target.value)} /></div>
            <Btn type="button" variant="ghost" onClick={addItem}><Plus size={14} /> Adicionar</Btn>
          </div>

          <div className="mt-2 overflow-hidden rounded-[10px] border border-border">
            {form.itens.length === 0 ? (
              <p className="px-3.5 py-3 text-[12.5px] text-dim">Nenhum item adicionado.</p>
            ) : form.itens.map((i) => (
              <div key={i.produto_id} className="flex items-center justify-between border-b border-hair px-3.5 py-2 text-[12.5px] last:border-b-0">
                <span className="font-semibold text-text">{prodPorId[i.produto_id] || `Produto ${i.produto_id}`}</span>
                <span className="flex items-center gap-3">
                  <span className="num text-dim">{i.quantidade}</span>
                  <button onClick={() => removeItem(i.produto_id)} aria-label="Remover item do kit" className="text-faint hover:text-danger"><X size={14} /></button>
                </span>
              </div>
            ))}
          </div>

          <label className="mt-3 flex items-center gap-2 text-[12.5px] text-text">
            <input type="checkbox" className="accent-[var(--accent)]" checked={form.ativo} onChange={(e) => setForm((f) => ({ ...f, ativo: e.target.checked }))} />
            Kit ativo (gera requisições no período)
          </label>

          <div className="mt-3 flex gap-2">
            <Btn onClick={salvar}>{editId ? "Salvar alterações" : "Criar kit"}</Btn>
            <Btn variant="ghost" onClick={() => { setForm(null); setEditId(null); }}>Cancelar</Btn>
          </div>
        </Card>
      )}

      {/* Lista de kits */}
      {kits === null ? (
        <SkeletonList rows={3} />
      ) : kits.length === 0 ? (
        !form && (
          <EmptyState Icone={Package} titulo="Nenhum kit ainda"
                      descricao="Crie um kit com itens e um período para o paciente receber envios automáticos.">
            <Btn onClick={novo}><Plus size={14} strokeWidth={2.2} /> Criar kit</Btn>
          </EmptyState>
        )
      ) : (
        <div className="space-y-2.5">
          {kits.map((k) => (
            <Card key={k.kitId} className="p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-mint text-accent"><Package size={17} strokeWidth={1.8} /></span>
                    <span className="text-[14px] font-bold text-text">{k.kitNome}</span>
                    {k.kitAtivo
                      ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
                      : <Badge cor="var(--dim)" bg="var(--panel3)">PAUSADO</Badge>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-dim">
                    <span>{rotuloPeriodo(k.kitIntervaloDias)} · {k.kitIntervaloDias} dias</span>
                    <span className="flex items-center gap-1"><CalendarClock size={13} /> Próximo: <b className="text-text">{fmtDia(k.kitProximaData)}</b></span>
                    <span>{k.itens.length} {k.itens.length === 1 ? "item" : "itens"}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => gerarAgora(k)} title="Gerar requisição agora"
                          className="flex h-8 items-center gap-1.5 rounded-md bg-accent px-2.5 text-[11.5px] font-bold text-white transition hover:brightness-105">
                    <Send size={13} /> Gerar agora
                  </button>
                  <IconBtn title={k.kitAtivo ? "Pausar" : "Ativar"} onClick={() => alternarAtivo(k)}><Power size={15} /></IconBtn>
                  <button onClick={() => editar(k)} className="rounded-md px-2 text-[11.5px] font-semibold text-accent hover:underline">editar</button>
                  <IconBtn title="Excluir" onClick={() => excluir(k)} danger><Trash2 size={15} /></IconBtn>
                </div>
              </div>

              {k.itens.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-hair pt-2.5">
                  {k.itens.map((i) => (
                    <span key={i.kiiId} className="rounded-[6px] bg-panel2 px-2 py-1 text-[11.5px] text-dim">
                      {i.produtoNome} <b className="num text-text">×{i.quantidade}</b>
                    </span>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, onClick, title, danger }) {
  return (
    <button onClick={onClick} title={title}
            className={`grid h-8 w-8 place-items-center rounded-md text-dim transition hover:bg-panel3 ${danger ? "hover:text-danger" : "hover:text-text"}`}>
      {children}
    </button>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
