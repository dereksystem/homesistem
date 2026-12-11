import { useEffect, useMemo, useState } from "react";
import { Archive, ArchiveRestore, ChevronDown, Copy, FileText, Plus, Send, Trash2, X } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, Input, Select, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const PERIODOS = ["1x ao dia", "12 em 12 horas", "8 em 8 horas", "6 em 6 horas", "4 em 4 horas", "Se necessário"];
const URGENCIAS = [
  { id: "PADRAO", rotulo: "Padrão" },
  { id: "RAPIDO", rotulo: "Rápido" },
  { id: "EMERGENCIA", rotulo: "Emergência" },
];

const hojeYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");
const maisTrintaDias = (inicio) => {
  if (!inicio) return undefined;
  const d = new Date(inicio + "T00:00:00");
  d.setDate(d.getDate() + 30);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const CABECALHO_VAZIO = { inicio: hojeYmd(), fim: "", descricao: "", observacao: "" };
const ITEM_VAZIO = { produtoId: "", dose: "", unidadeId: "", modoAdm: "", frequencia: PERIODOS[0] };

export default function PrescricaoPaciente({ pacId }) {
  const [produtos, setProdutos] = useState([]);
  const [unidades, setUnidades] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [receitas, setReceitas] = useState([]);
  const [arquivadas, setArquivadas] = useState([]);

  const [aberta, setAberta] = useState(false);
  const [cab, setCab] = useState(CABECALHO_VAZIO);
  const [item, setItem] = useState(ITEM_VAZIO);
  const [itens, setItens] = useState([]);

  const [expandida, setExpandida] = useState(null);
  const [verArquivadas, setVerArquivadas] = useState(false);
  const [solicitar, setSolicitar] = useState(null); // { rec, urgencia, qtd: {produtoId: n} }
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  const [novaMed, setNovaMed] = useState(null);
  const [novaUni, setNovaUni] = useState(null);

  const prodPorId = useMemo(() => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])), [produtos]);
  const uniPorId = useMemo(() => Object.fromEntries(unidades.map((u) => [u.uniId, u.uniSigla])), [unidades]);
  const usuPorId = useMemo(() => Object.fromEntries(usuarios.map((u) => [u.usuId, u.usuNome])), [usuarios]);

  async function carregar() {
    try {
      const [p, u, us, r, a] = await Promise.all([
        api.get("/produtos"),
        api.get("/apoio/unidades"),
        api.get("/usuarios").catch(() => ({ data: [] })),
        api.get(`/pacientes/${pacId}/receitas`),
        api.get(`/pacientes/${pacId}/receitas`, { params: { arquivadas: true } }).catch(() => ({ data: [] })),
      ]);
      setProdutos(p.data); setUnidades(u.data); setUsuarios(us.data); setReceitas(r.data); setArquivadas(a.data);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar prescrições."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacId]);

  const setC = (k) => (e) => setCab((c) => ({ ...c, [k]: e.target.value }));
  const setI = (k) => (e) => setItem((it) => ({ ...it, [k]: e.target.value }));

  // Título da prescrição = descrição informada (fallback: 1ª medicação / #id).
  const tituloDe = (r) =>
    (r.recDescricao && r.recDescricao.trim()) ||
    (r.itens[0] ? (prodPorId[r.itens[0].rciProdutoId] || `Produto ${r.itens[0].rciProdutoId}`) : `Prescrição #${r.recId}`);

  function adicionarItem() {
    if (!item.produtoId) return toast.error("Selecione a medicação antes de adicionar.");
    if (itens.some((i) => i.produtoId === item.produtoId)) return toast.error("Essa medicação já está na prescrição.");
    setItens((arr) => [...arr, { ...item }]);
    setItem(ITEM_VAZIO);
  }
  function fecharForm() {
    setAberta(false); setCab(CABECALHO_VAZIO); setItem(ITEM_VAZIO); setItens([]); setNovaMed(null); setNovaUni(null);
  }

  async function salvar() {
    if (itens.length === 0) return toast.error("Adicione ao menos um medicamento à prescrição.");
    if (!cab.inicio) return toast.error("Informe a data de início da administração.");
    if (cab.fim && cab.fim < cab.inicio) return toast.error("A previsão de fim não pode ser antes do início.");
    if (cab.fim && (new Date(cab.fim) - new Date(cab.inicio)) / 86400000 > 30)
      return toast.error("A janela de administração não pode exceder 30 dias.");
    try {
      await api.post(`/pacientes/${pacId}/receitas`, {
        data: hojeYmd(), permanente: false,
        periodo_inicio: cab.inicio, periodo_fim: cab.fim || null,
        descricao: cab.descricao || null, observacao: cab.observacao || null,
        itens: itens.map((i) => ({
          produto_id: Number(i.produtoId), dose: i.dose || null,
          unidade_id: i.unidadeId ? Number(i.unidadeId) : null,
          modo_administracao: i.modoAdm || null, frequencia: i.frequencia || null,
        })),
      });
      toast.success("Prescrição lançada."); fecharForm(); await carregar();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível salvar a prescrição.");
    }
  }

  async function salvarNovaMed() {
    if (!novaMed.nome || !novaMed.unidadeId) return toast.error("Informe nome e unidade da medicação.");
    try {
      const { data } = await api.post("/produtos", { proNome: novaMed.nome, proUnidadeId: Number(novaMed.unidadeId), proTipo: "MEDICAMENTO", proEan: null });
      await carregar(); setItem((it) => ({ ...it, produtoId: String(data.proId) })); setNovaMed(null);
    } catch (e) { toast.error(e.response?.data?.detail || "Falha ao cadastrar a medicação."); }
  }
  async function salvarNovaUni() {
    if (!novaUni.sigla) return toast.error("Informe a sigla da unidade.");
    try {
      const { data } = await api.post("/apoio/unidades", { uniSigla: novaUni.sigla, uniDescricao: novaUni.descricao || novaUni.sigla });
      await carregar(); setItem((it) => ({ ...it, unidadeId: String(data.uniId) })); setNovaUni(null);
    } catch (e) { toast.error(e.response?.data?.detail || "Falha ao cadastrar a unidade."); }
  }

  async function arquivar(recId) {
    try { await api.post(`/pacientes/${pacId}/receitas/${recId}/arquivar`); toast.success("Prescrição arquivada."); await carregar(); }
    catch (e) { toast.error(e.response?.data?.detail || "Falha ao arquivar."); }
  }
  async function desarquivar(recId) {
    try { await api.post(`/pacientes/${pacId}/receitas/${recId}/desarquivar`); toast.success("Prescrição reativada."); await carregar(); }
    catch (e) { toast.error(e.response?.data?.detail || "Falha ao desarquivar."); }
  }

  // Abre o formulário de nova prescrição já preenchido com uma arquivada.
  function usarComoBase(arch) {
    setCab({ inicio: hojeYmd(), fim: "", descricao: arch.recDescricao || "", observacao: arch.recObservacao || "" });
    setItens(arch.itens.map((it) => ({
      produtoId: String(it.rciProdutoId), dose: it.rciDose || "",
      unidadeId: it.rciUnidadeId ? String(it.rciUnidadeId) : "",
      modoAdm: it.rciModoAdministracao || "", frequencia: it.rciFrequencia || PERIODOS[0],
    })));
    setItem(ITEM_VAZIO); setAberta(true); setVerArquivadas(false);
  }

  function abrirSolicitar(r) {
    setSolicitar({ rec: r, urgencia: "PADRAO", qtd: Object.fromEntries(r.itens.map((it) => [it.rciProdutoId, 1])) });
  }
  async function confirmarSolicitar() {
    const itensReq = solicitar.rec.itens
      .map((it) => ({ produto_id: it.rciProdutoId, quantidade: Number(solicitar.qtd[it.rciProdutoId]) || 0 }))
      .filter((i) => i.quantidade > 0);
    if (itensReq.length === 0) return toast.error("Informe a quantidade de ao menos um item.");
    try {
      const { data } = await api.post(`/pacientes/${pacId}/receitas/${solicitar.rec.recId}/solicitar`, {
        urgencia: solicitar.urgencia, itens: itensReq,
      });
      setSolicitar(null);
      toast.success(`Solicitação #${data.reqId} criada — aguardando separação na farmácia.`);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível criar a solicitação.");
    }
  }

  return (
    <div className="space-y-3.5">
      {!aberta ? (
        <Btn onClick={() => setAberta(true)}><Plus size={14} strokeWidth={2.2} /> Adicionar prescrição</Btn>
      ) : (
        <>
          <Card className="p-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Dados da prescrição</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div><Lbl>Início da administração</Lbl><Input type="date" value={cab.inicio} onChange={setC("inicio")} /></div>
              <div><Lbl>Previsão de fim (máx. 30 dias)</Lbl><Input type="date" value={cab.fim} onChange={setC("fim")} min={cab.inicio} max={maisTrintaDias(cab.inicio)} /></div>
              <div><Lbl>Data de cadastro</Lbl><Input type="text" value={fmt(hojeYmd())} readOnly disabled className="cursor-not-allowed opacity-70" title="A data de cadastro é fixada no momento do registro" /></div>
            </div>
            <div className="mt-3">
              <Lbl>Descrição (título da prescrição)</Lbl>
              <textarea value={cab.descricao} onChange={setC("descricao")} rows="2"
                        placeholder="Ex.: Tratamento de infecção / Controle de pressão..."
                        className="w-full rounded-lg border border-border bg-panel px-3 py-2 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-accent" />
            </div>
            <div className="mt-3"><Lbl>Observação</Lbl><Input value={cab.observacao} onChange={setC("observacao")} placeholder="Opcional" /></div>
          </Card>

          <Card className="p-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Medicamentos da prescrição</div>
            {itens.length > 0 && (
              <div className="mb-3 space-y-2">
                {itens.map((i, idx) => (
                  <div key={idx} className="flex items-center gap-3 rounded-lg border border-border bg-panel2 px-3 py-2">
                    <div className="flex-1 text-[12.5px]">
                      <span className="font-semibold text-text">{prodPorId[i.produtoId] || `Produto ${i.produtoId}`}</span>
                      <span className="text-dim">{" · "}{[i.dose && `${i.dose} ${uniPorId[i.unidadeId] || ""}`.trim(), i.modoAdm, i.frequencia].filter(Boolean).join(" · ")}</span>
                    </div>
                    <button onClick={() => setItens((arr) => arr.filter((_, j) => j !== idx))} aria-label="Remover medicamento da prescrição" className="grid h-7 w-7 place-items-center rounded-lg text-faint transition hover:bg-panel3 hover:text-danger"><Trash2 size={15} strokeWidth={1.8} /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-lg border border-dashed border-border bg-panel2 p-3">
              <Lbl>Medicação</Lbl>
              <div className="flex gap-2">
                <Select className="flex-1" value={item.produtoId} onChange={setI("produtoId")}>
                  <option value="">Selecione a medicação…</option>
                  {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
                </Select>
                <Btn type="button" variant="ghost" onClick={() => setNovaMed({ nome: "", unidadeId: "" })}><Plus size={14} strokeWidth={2.2} /> Nova</Btn>
              </div>
              {novaMed && (
                <div className="mt-2 rounded-lg border border-border bg-panel p-3">
                  <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.06em] text-faint">Cadastrar medicação</div>
                  <div className="flex flex-wrap gap-2">
                    <Input className="min-w-[160px] flex-1" placeholder="Nome da medicação" value={novaMed.nome} onChange={(e) => setNovaMed((m) => ({ ...m, nome: e.target.value }))} />
                    <Select className="w-40" value={novaMed.unidadeId} onChange={(e) => setNovaMed((m) => ({ ...m, unidadeId: e.target.value }))}>
                      <option value="">Unidade…</option>
                      {unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla}</option>)}
                    </Select>
                    <Btn type="button" onClick={salvarNovaMed}>Salvar</Btn>
                    <Btn type="button" variant="ghost" onClick={() => setNovaMed(null)}>Cancelar</Btn>
                  </div>
                </div>
              )}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><Lbl>Dosagem do paciente</Lbl><Input value={item.dose} onChange={setI("dose")} placeholder="ex.: 500" /></div>
                <div>
                  <Lbl>Unidade da dosagem</Lbl>
                  <div className="flex gap-2">
                    <Select className="flex-1" value={item.unidadeId} onChange={setI("unidadeId")}>
                      <option value="">Unidade…</option>
                      {unidades.map((u) => <option key={u.uniId} value={u.uniId}>{u.uniSigla} — {u.uniDescricao}</option>)}
                    </Select>
                    <Btn type="button" variant="ghost" onClick={() => setNovaUni({ sigla: "", descricao: "" })}><Plus size={14} strokeWidth={2.2} /></Btn>
                  </div>
                </div>
              </div>
              {novaUni && (
                <div className="mt-2 rounded-lg border border-border bg-panel p-3">
                  <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.06em] text-faint">Cadastrar unidade</div>
                  <div className="flex flex-wrap gap-2">
                    <Input className="w-28" placeholder="Sigla (mg)" value={novaUni.sigla} onChange={(e) => setNovaUni((u) => ({ ...u, sigla: e.target.value }))} />
                    <Input className="min-w-[160px] flex-1" placeholder="Descrição (miligrama)" value={novaUni.descricao} onChange={(e) => setNovaUni((u) => ({ ...u, descricao: e.target.value }))} />
                    <Btn type="button" onClick={salvarNovaUni}>Salvar</Btn>
                    <Btn type="button" variant="ghost" onClick={() => setNovaUni(null)}>Cancelar</Btn>
                  </div>
                </div>
              )}
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><Lbl>Modo de administração</Lbl><Input value={item.modoAdm} onChange={setI("modoAdm")} placeholder="ex.: Via oral" /></div>
                <div><Lbl>Período de administração</Lbl>
                  <Select value={item.frequencia} onChange={setI("frequencia")}>{PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
                </div>
              </div>
              <Btn type="button" variant="ghost" className="mt-3 w-full" onClick={adicionarItem}><Plus size={14} strokeWidth={2.2} /> Adicionar medicamento à prescrição</Btn>
            </div>
          </Card>

          <div className="flex gap-2">
            <Btn onClick={salvar}>Salvar prescrição{itens.length > 0 ? ` (${itens.length})` : ""}</Btn>
            <Btn variant="ghost" onClick={fecharForm}>Cancelar</Btn>
          </div>
        </>
      )}

      {/* Prescrições ativas */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Prescrições ativas</span>
          <Btn variant="ghost" onClick={() => setVerArquivadas(true)}>
            <Archive size={13} /> Arquivadas{arquivadas.length ? ` (${arquivadas.length})` : ""}
          </Btn>
        </div>
        {carregando ? (
          <SkeletonList rows={3} />
        ) : receitas.length === 0 ? (
          <EmptyState Icone={FileText} titulo="Nenhuma prescrição ativa"
                      descricao="Adicione uma prescrição com os medicamentos, doses e período de administração." />
        ) : (
          <div className="space-y-2">
            {receitas.map((r) => {
              const aberto = expandida === r.recId;
              return (
                <Card key={r.recId}>
                  <button onClick={() => setExpandida(aberto ? null : r.recId)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-text">{tituloDe(r)}</div>
                      <div className="text-[11.5px] text-dim">{fmt(r.recPeriodoInicio)} → {fmt(r.recPeriodoFim)} · {r.itens.length} medicamento(s) · lançado por {usuPorId[r.recUsuarioId] || "—"}</div>
                    </div>
                    <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVA</Badge>
                    <ChevronDown size={16} className="text-faint" style={{ transform: aberto ? "rotate(180deg)" : "none" }} />
                  </button>
                  {aberto && (
                    <div className="border-t border-hair px-4 py-3">
                      <Detalhe r={r} prodPorId={prodPorId} uniPorId={uniPorId} usuPorId={usuPorId} />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Btn onClick={() => abrirSolicitar(r)}><Send size={13} /> Criar solicitação</Btn>
                        <Btn variant="ghost" onClick={() => arquivar(r.recId)}><Archive size={13} /> Arquivar</Btn>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: prescrições arquivadas */}
      {verArquivadas && (
        <div className="fixed inset-0 z-40 grid place-items-center p-4 animate-[fadein_.15s_ease]">
          <div className="absolute inset-0" style={{ background: "var(--over)" }} onClick={() => setVerArquivadas(false)} />
          <div className="relative w-full max-w-lg overflow-hidden rounded-[14px] border border-border bg-panel shadow-win">
            <div className="flex items-center justify-between border-b border-hair px-4 py-3">
              <span className="flex items-center gap-2 text-[14px] font-extrabold text-text"><Archive size={16} /> Prescrições arquivadas</span>
              <button onClick={() => setVerArquivadas(false)} aria-label="Fechar prescrições arquivadas" className="grid h-7 w-7 place-items-center rounded-lg text-dim hover:bg-panel3"><X size={16} /></button>
            </div>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto p-4">
              {arquivadas.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-dim">Nenhuma prescrição arquivada.</p>
              ) : arquivadas.map((r) => (
                <Card key={r.recId} className="p-3">
                  <div className="text-[13px] font-bold text-text">{tituloDe(r)}</div>
                  <div className="text-[11px] text-dim">{fmt(r.recPeriodoInicio)} → {fmt(r.recPeriodoFim)} · {r.itens.length} medicamento(s)</div>
                  <div className="mt-1 text-[11.5px] text-dim">{r.itens.map((it) => prodPorId[it.rciProdutoId] || `Produto ${it.rciProdutoId}`).join(", ")}</div>
                  <div className="mt-2.5 flex gap-2">
                    <Btn onClick={() => usarComoBase(r)}><Copy size={13} /> Usar como base</Btn>
                    <Btn variant="ghost" onClick={() => desarquivar(r.recId)}><ArchiveRestore size={13} /> Desarquivar</Btn>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: criar solicitação a partir da prescrição */}
      {solicitar && (
        <div className="fixed inset-0 z-40 grid place-items-center p-4 animate-[fadein_.15s_ease]">
          <div className="absolute inset-0" style={{ background: "var(--over)" }} onClick={() => setSolicitar(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-[14px] border border-border bg-panel shadow-win">
            <div className="flex items-center justify-between border-b border-hair px-4 py-3">
              <span className="flex items-center gap-2 text-[14px] font-extrabold text-text"><Send size={16} /> Criar solicitação</span>
              <button onClick={() => setSolicitar(null)} aria-label="Fechar solicitação" className="grid h-7 w-7 place-items-center rounded-lg text-dim hover:bg-panel3"><X size={16} /></button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-4">
              <p className="mb-3 text-[12px] text-dim">Itens a separar na farmácia e entregar na casa do paciente. Ajuste as quantidades.</p>
              <div className="space-y-2">
                {solicitar.rec.itens.map((it) => (
                  <div key={it.rciId} className="flex items-center gap-3 rounded-lg border border-border bg-panel2 px-3 py-2">
                    <div className="flex-1 text-[12.5px] font-semibold text-text">{prodPorId[it.rciProdutoId] || `Produto ${it.rciProdutoId}`}</div>
                    <Input type="number" min="0" step="0.001" className="w-24"
                           value={solicitar.qtd[it.rciProdutoId]}
                           onChange={(e) => setSolicitar((s) => ({ ...s, qtd: { ...s.qtd, [it.rciProdutoId]: e.target.value } }))} />
                  </div>
                ))}
              </div>
              <div className="mt-3"><Lbl>Urgência</Lbl>
                <Select value={solicitar.urgencia} onChange={(e) => setSolicitar((s) => ({ ...s, urgencia: e.target.value }))}>
                  {URGENCIAS.map((u) => <option key={u.id} value={u.id}>{u.rotulo}</option>)}
                </Select>
              </div>
            </div>
            <div className="flex gap-2 border-t border-hair px-4 py-3">
              <Btn onClick={confirmarSolicitar}><Send size={13} /> Criar solicitação</Btn>
              <Btn variant="ghost" onClick={() => setSolicitar(null)}>Cancelar</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Detalhe({ r, prodPorId, uniPorId, usuPorId }) {
  return (
    <>
      {r.recDescricao && <p className="mb-3 rounded-lg bg-panel2 p-3 text-[12.5px] text-text">{r.recDescricao}</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px] sm:grid-cols-4">
        <Info rotulo="Data de cadastro" valor={fmt(r.recData)} />
        <Info rotulo="Início" valor={fmt(r.recPeriodoInicio)} />
        <Info rotulo="Previsão de fim" valor={fmt(r.recPeriodoFim)} />
        <Info rotulo="Lançado por" valor={usuPorId[r.recUsuarioId] || "—"} />
      </div>
      <div className="mt-3 space-y-2">
        {r.itens.map((it) => (
          <div key={it.rciId} className="rounded-lg bg-panel2 p-3">
            <div className="text-[13px] font-semibold text-text">{prodPorId[it.rciProdutoId] || `Produto ${it.rciProdutoId}`}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-dim">
              {it.rciDose != null && <span>Dosagem: <b className="text-text">{it.rciDose} {uniPorId[it.rciUnidadeId] || ""}</b></span>}
              {it.rciModoAdministracao && <span>Modo: <b className="text-text">{it.rciModoAdministracao}</b></span>}
              {it.rciFrequencia && <span>Período: <b className="text-text">{it.rciFrequencia}</b></span>}
            </div>
          </div>
        ))}
      </div>
      {r.recObservacao && <p className="mt-2 text-[11.5px] text-dim">Obs.: {r.recObservacao}</p>}
    </>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
const Info = ({ rotulo, valor }) => (
  <div>
    <div className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">{rotulo}</div>
    <div className="text-text">{valor}</div>
  </div>
);
