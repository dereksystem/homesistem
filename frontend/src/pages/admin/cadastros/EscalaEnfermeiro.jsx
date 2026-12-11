import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Repeat, Trash2, X } from "lucide-react";
import api from "../../../api/client.js";
import { Btn, Card, Input, Select } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const REGIMES = {
  "12x36": { trabalho: 12, descanso: 36 },
  "24x48": { trabalho: 24, descanso: 48 },
  "24x72": { trabalho: 24, descanso: 72 },
  "24x24": { trabalho: 24, descanso: 24 },
};
const cicloDias = (tipo) => (REGIMES[tipo].trabalho + REGIMES[tipo].descanso) / 24;

const VIEWS = [
  { id: "diario", rotulo: "Diário" },
  { id: "semanal", rotulo: "Semanal" },
  { id: "quinzenal", rotulo: "Quinzenal" },
  { id: "mensal", rotulo: "Mensal" },
];
const HORIZONTE_DIAS = 120;

const PALETA = ["#10a06b", "#6366f1", "#0ea5e9", "#d97706", "#db2777", "#0891b2", "#7c3aed"];
const corDe = (usuId) => PALETA[Math.abs(usuId) % PALETA.length];
const tintDe = (usuId) => `color-mix(in srgb, ${corDe(usuId)} 16%, transparent)`;
const iniciais = (nome) => (nome || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(d.getDate() + n); return x; };

function calcSaida(entrada, trabalhoH) {
  const [h, m] = entrada.split(":").map(Number);
  const tot = (h * 60 + m + trabalhoH * 60) % (24 * 60);
  return `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
}
const cruzaDia = (entrada, saida) => saida <= entrada;

function rangeFor(view, anchor) {
  const y = anchor.getFullYear(), mo = anchor.getMonth(), d = anchor.getDate();
  if (view === "diario") return { start: new Date(y, mo, d), dias: 1, blanks: 0 };
  if (view === "semanal") { const s = new Date(y, mo, d - anchor.getDay()); return { start: s, dias: 7, blanks: 0 }; }
  if (view === "quinzenal") { const s = new Date(y, mo, d); return { start: s, dias: 15, blanks: s.getDay() }; }
  const s = new Date(y, mo, 1); return { start: s, dias: new Date(y, mo + 1, 0).getDate(), blanks: s.getDay() };
}

export default function EscalaEnfermeiro({ pacId, vinculos, nomePorId }) {
  const hoje = new Date();
  const [gerUsuarioId, setGerUsuarioId] = useState("");
  const [tipo, setTipo] = useState("12x36");
  const [dataInicio, setDataInicio] = useState(ymd(hoje));
  const [entrada, setEntrada] = useState("07:00");

  const [view, setView] = useState("mensal");
  const [anchor, setAnchor] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [escalas, setEscalas] = useState([]);
  const [exclusoes, setExclusoes] = useState([]);
  const [recarga, setRecarga] = useState(0);
  const [diaSel, setDiaSel] = useState(null);
  const toast = useToast();

  // Edição em lote (todos os plantões de um enfermeiro).
  const [loteOpen, setLoteOpen] = useState(false);
  const [lote, setLote] = useState({ usuarioId: "", entrada: "", saida: "", tipo: "", inicio: "", fim: "" });

  useEffect(() => {
    if (!gerUsuarioId && vinculos.length > 0) setGerUsuarioId(String(vinculos[0].ptcUsuarioId));
  }, [vinculos, gerUsuarioId]);

  const { start, dias, blanks } = rangeFor(view, anchor);

  async function carregar() {
    const params = { inicio: ymd(start), fim: ymd(addDays(start, dias - 1)) };
    const [esc, exc] = await Promise.all([
      api.get(`/pacientes/${pacId}/escalas`, { params }),
      api.get(`/pacientes/${pacId}/escalas/exclusoes`, { params }).catch(() => ({ data: [] })),
    ]);
    setEscalas(esc.data);
    setExclusoes(exc.data);
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar a escala."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, anchor, recarga, pacId]);

  const porDia = useMemo(() => {
    const m = {};
    for (const e of escalas) (m[e.escData] ||= []).push(e);
    return m;
  }, [escalas]);
  const exclPorDia = useMemo(() => {
    const m = {};
    for (const e of exclusoes) (m[e.exclData] ||= []).push(e);
    return m;
  }, [exclusoes]);

  const saidaPreview = calcSaida(entrada, REGIMES[tipo].trabalho);
  const refetch = () => setRecarga((r) => r + 1);

  async function gerar() {
    if (!gerUsuarioId) return toast.error("Selecione um enfermeiro.");
    if (!dataInicio) return toast.error("Informe a data de início.");
    const passo = cicloDias(tipo);
    const ini = parseYmd(dataInicio);
    const datas = [];
    for (let k = 0; k <= HORIZONTE_DIAS; k += passo) datas.push(ymd(addDays(ini, k)));
    try {
      await api.post(`/pacientes/${pacId}/escalas`, {
        usuario_id: Number(gerUsuarioId), tipo, hora_entrada: entrada, hora_saida: saidaPreview,
        datas, limpar_periodo: true,
      });
      setAnchor(new Date(ini.getFullYear(), ini.getMonth(), view === "mensal" ? 1 : ini.getDate()));
      refetch();
      toast.success("Escala gerada.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao gerar a escala.");
    }
  }

  function abrirLote() {
    setLote((l) => ({ ...l, usuarioId: l.usuarioId || gerUsuarioId || (vinculos[0] && String(vinculos[0].ptcUsuarioId)) || "" }));
    setLoteOpen((v) => !v);
  }
  async function aplicarLote() {
    if (!lote.usuarioId) return toast.error("Selecione o enfermeiro.");
    if (!lote.entrada && !lote.saida && !lote.tipo) return toast.error("Informe entrada, saída ou regime para alterar.");
    const body = { usuario_id: Number(lote.usuarioId) };
    if (lote.entrada) body.hora_entrada = lote.entrada;
    if (lote.saida) body.hora_saida = lote.saida;
    if (lote.tipo) body.tipo = lote.tipo;
    if (lote.inicio) body.inicio = lote.inicio;
    if (lote.fim) body.fim = lote.fim;
    try {
      const { data } = await api.post(`/pacientes/${pacId}/escalas/editar-lote`, body);
      toast.success(`${data.atualizados} plantão(ões) atualizado(s).`);
      refetch();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao editar em lote.");
    }
  }
  const setL = (k) => (e) => setLote((l) => ({ ...l, [k]: e.target.value }));

  function navegar(delta) {
    setAnchor((a) => {
      if (view === "diario") return addDays(a, delta);
      if (view === "semanal") return addDays(a, delta * 7);
      if (view === "quinzenal") return addDays(a, delta * 15);
      return new Date(a.getFullYear(), a.getMonth() + delta, 1);
    });
  }

  function titulo() {
    if (view === "mensal") return `${MESES[start.getMonth()]} ${start.getFullYear()}`;
    if (view === "diario") return start.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
    const end = addDays(start, dias - 1);
    return `${start.toLocaleDateString("pt-BR")} – ${end.toLocaleDateString("pt-BR")}`;
  }

  const hojeYmd = ymd(hoje);
  if (vinculos.length === 0) {
    return <Card className="p-5 text-center text-[12.5px] text-dim">Atribua um enfermeiro acima para montar a escala.</Card>;
  }
  const celulas = [...Array(blanks).fill(null), ...Array.from({ length: dias }, (_, i) => addDays(start, i))];

  return (
    <div className="space-y-3.5">
      {/* Gerador */}
      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">
          <CalendarDays size={14} /> Gerar escala de plantão
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Lbl>Profissional</Lbl>
            <Select value={gerUsuarioId} onChange={(e) => setGerUsuarioId(e.target.value)}>
              {vinculos.map((v) => <option key={v.ptcUsuarioId} value={v.ptcUsuarioId}>{nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}</option>)}
            </Select>
          </div>
          <div>
            <Lbl>Tipo de escala</Lbl>
            <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {Object.keys(REGIMES).map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>
          <div><Lbl>Data de início</Lbl><Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} /></div>
          <div><Lbl>Horário de entrada</Lbl><Input type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} /></div>
        </div>
        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <Btn onClick={gerar}>Gerar escala</Btn>
          <Btn variant="ghost" onClick={abrirLote}><Pencil size={13} /> Editar em lote</Btn>
          <span className="text-[11.5px] text-faint">
            Trabalha <b className="text-dim">{REGIMES[tipo].trabalho}h</b> · descansa <b className="text-dim">{REGIMES[tipo].descanso}h</b> ·
            saída <b className="text-dim">{saidaPreview}{cruzaDia(entrada, saidaPreview) ? " (+1)" : ""}</b> ·
            a cada <b className="text-dim">{cicloDias(tipo)} dia(s)</b>
          </span>
        </div>
      </Card>

      {/* Editar em lote: todos os plantões de um enfermeiro */}
      {loteOpen && (
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">
            <Pencil size={14} /> Editar todos os plantões do enfermeiro
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Lbl>Enfermeiro</Lbl>
              <Select value={lote.usuarioId} onChange={setL("usuarioId")}>
                <option value="">Selecione…</option>
                {vinculos.map((v) => <option key={v.ptcUsuarioId} value={v.ptcUsuarioId}>{nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Lbl>Nova entrada</Lbl>
                <Input type="time" value={lote.entrada}
                       onChange={(e) => { const v = e.target.value; setLote((l) => ({ ...l, entrada: v, saida: REGIMES[l.tipo] ? calcSaida(v, REGIMES[l.tipo].trabalho) : l.saida })); }} />
              </div>
              <div><Lbl>Nova saída</Lbl><Input type="time" value={lote.saida} onChange={setL("saida")} /></div>
            </div>
            <div>
              <Lbl>Novo regime</Lbl>
              <Select value={lote.tipo}
                      onChange={(e) => { const v = e.target.value; setLote((l) => ({ ...l, tipo: v, saida: (REGIMES[v] && l.entrada) ? calcSaida(l.entrada, REGIMES[v].trabalho) : l.saida })); }}>
                <option value="">— manter —</option>
                {Object.keys(REGIMES).map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2">
              <div><Lbl>De (opcional)</Lbl><Input type="date" value={lote.inicio} onChange={setL("inicio")} /></div>
              <div><Lbl>Até (opcional)</Lbl><Input type="date" value={lote.fim} onChange={setL("fim")} /></div>
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap items-center gap-3">
            <Btn onClick={aplicarLote}>Aplicar a todos os plantões</Btn>
            <Btn variant="ghost" onClick={() => setLoteOpen(false)}>Fechar</Btn>
            <span className="text-[11.5px] text-faint">
              Deixe os campos em branco para mantê-los. Sem período, altera todos os plantões do enfermeiro.
            </span>
          </div>
        </Card>
      )}

      {/* Filtro de visualização */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex overflow-hidden rounded-lg border border-border bg-panel text-[11.5px] font-semibold">
          {VIEWS.map((v, i) => (
            <button key={v.id} onClick={() => setView(v.id)}
                    className={`px-3 py-[7px] transition ${i > 0 ? "border-l border-border" : ""}`}
                    style={view === v.id ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>{v.rotulo}</button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold capitalize text-text">{titulo()}</span>
          <button onClick={() => navegar(-1)} aria-label="Período anterior" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-dim transition hover:bg-panel3"><ChevronLeft size={16} /></button>
          <button onClick={() => navegar(1)} aria-label="Próximo período" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-dim transition hover:bg-panel3"><ChevronRight size={16} /></button>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {vinculos.map((v) => (
          <span key={v.ptcUsuarioId} className="flex items-center gap-1.5 text-[11px] text-dim">
            <span className="grid h-4 w-4 place-items-center rounded-[4px] text-[8px] font-bold" style={{ color: corDe(v.ptcUsuarioId), background: tintDe(v.ptcUsuarioId) }}>{iniciais(nomePorId[v.ptcUsuarioId])}</span>
            {nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}
          </span>
        ))}
      </div>

      {/* Calendário */}
      <Card className="p-4">
        {view === "diario" ? (
          <DiaDetalhe pacId={pacId} dataYmd={ymd(start)} shifts={porDia[ymd(start)] || []} exclusoes={exclPorDia[ymd(start)] || []}
                      vinculos={vinculos} nomePorId={nomePorId} ehHoje={ymd(start) === hojeYmd} onChange={refetch} />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {DIAS_SEMANA.map((d) => <div key={d} className="pb-1 text-center text-[10px] font-bold uppercase tracking-[0.04em] text-faint">{d}</div>)}
            {celulas.map((data, i) => {
              if (data === null) return <div key={`v${i}`} />;
              const k = ymd(data);
              const shifts = porDia[k] || [];
              return (
                <button key={k} onClick={() => setDiaSel(k)}
                        className="min-h-[66px] rounded-[10px] border p-1.5 text-left transition hover:border-accent"
                        style={shifts.length ? { borderColor: "var(--border)", background: "var(--panel)" } : { borderColor: "var(--hair)", background: "var(--panel2)" }}>
                  <span className="num text-[11.5px] font-bold" style={{ color: k === hojeYmd ? "var(--accent)" : "var(--dim)" }}>{data.getDate()}{k === hojeYmd ? " •" : ""}</span>
                  {shifts.length === 0 ? (
                    <div className="mt-2 text-[9px] font-semibold uppercase tracking-[0.05em] text-faint">folga</div>
                  ) : (
                    <div className="mt-1 flex flex-col gap-0.5">
                      {shifts.slice(0, 3).map((s) => (
                        <span key={s.escId} className="flex items-center gap-1">
                          <span className="grid h-[14px] min-w-[16px] place-items-center rounded-[4px] px-0.5 text-[8px] font-bold" style={{ color: corDe(s.escUsuarioId), background: tintDe(s.escUsuarioId) }}>{iniciais(nomePorId[s.escUsuarioId])}</span>
                          <span className="mono text-[8.5px] text-dim">{s.escHoraEntrada}</span>
                          {s.escSubDeUsuarioId && <Repeat size={9} className="text-warn" />}
                        </span>
                      ))}
                      {shifts.length > 3 && <span className="text-[8px] font-semibold text-faint">+{shifts.length - 3}</span>}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Modal do dia */}
      {diaSel && (
        <div className="fixed inset-0 z-40 grid place-items-center p-4 animate-[fadein_.15s_ease]">
          <div className="absolute inset-0" style={{ background: "var(--over)" }} onClick={() => setDiaSel(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-[14px] border border-border bg-panel shadow-win">
            <div className="flex items-center justify-between border-b border-hair px-4 py-3">
              <span className="text-[14px] font-extrabold capitalize text-text">{parseYmd(diaSel).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</span>
              <button onClick={() => setDiaSel(null)} aria-label="Fechar detalhes do dia" className="grid h-7 w-7 place-items-center rounded-lg text-dim hover:bg-panel3"><X size={16} /></button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-4">
              <DiaShifts pacId={pacId} shifts={porDia[diaSel] || []} exclusoes={exclPorDia[diaSel] || []} vinculos={vinculos} nomePorId={nomePorId} onChange={refetch} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Lista de plantões do dia + editar / substituir / excluir (com motivo) + excluídos.
function DiaShifts({ pacId, shifts, exclusoes, vinculos, nomePorId, onChange }) {
  const [acao, setAcao] = useState(null); // { escId, tipo: 'edit'|'sub'|'excluir' }
  const [novoId, setNovoId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [edEntrada, setEdEntrada] = useState("");
  const [edSaida, setEdSaida] = useState("");
  const [edTipo, setEdTipo] = useState("");
  const toast = useToast();

  const ocupados = useMemo(() => new Set(shifts.map((s) => s.escUsuarioId)), [shifts]);

  function abrir(s, tipo) {
    setNovoId(""); setMotivo("");
    setEdEntrada(s.escHoraEntrada || ""); setEdSaida(s.escHoraSaida || ""); setEdTipo(s.escTipo || "");
    setAcao(acao && acao.escId === s.escId && acao.tipo === tipo ? null : { escId: s.escId, tipo });
  }
  const fechar = () => setAcao(null);

  async function confirmarSub(escId) {
    if (!novoId) return toast.error("Selecione o enfermeiro substituto.");
    try {
      await api.post(`/pacientes/${pacId}/escalas/${escId}/substituir`, { novo_usuario_id: Number(novoId), motivo: motivo || null });
      fechar(); await onChange(); toast.success("Plantão substituído.");
    } catch (e) { toast.error(e.response?.data?.detail || "Falha ao substituir."); }
  }
  async function confirmarEdit(escId) {
    try {
      await api.patch(`/pacientes/${pacId}/escalas/${escId}`, { hora_entrada: edEntrada || null, hora_saida: edSaida || null, tipo: edTipo || null });
      fechar(); await onChange(); toast.success("Plantão atualizado.");
    } catch (e) { toast.error(e.response?.data?.detail || "Falha ao editar."); }
  }
  async function confirmarExcluir(escId) {
    try {
      await api.post(`/pacientes/${pacId}/escalas/${escId}/excluir`, { motivo: motivo || null });
      fechar(); await onChange(); toast.success("Plantão excluído.");
    } catch (e) { toast.error(e.response?.data?.detail || "Falha ao excluir."); }
  }

  return (
    <div className="space-y-2.5">
      {shifts.length === 0 ? (
        <p className="py-3 text-center text-[12.5px] text-dim">Folga — nenhum plantão neste dia.</p>
      ) : shifts.map((s) => {
        const overnight = cruzaDia(s.escHoraEntrada || "", s.escHoraSaida || "");
        const disponiveis = vinculos.filter((v) => v.ptcUsuarioId !== s.escUsuarioId && !ocupados.has(v.ptcUsuarioId));
        const aberto = acao && acao.escId === s.escId;
        return (
          <div key={s.escId} className="rounded-[12px] border border-border bg-panel2 p-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-full text-[12px] font-bold" style={{ color: corDe(s.escUsuarioId), background: tintDe(s.escUsuarioId) }}>{iniciais(nomePorId[s.escUsuarioId])}</span>
              <div className="flex-1 min-w-0">
                <div className="truncate text-[13.5px] font-bold text-text">{nomePorId[s.escUsuarioId] || `Usuário ${s.escUsuarioId}`}</div>
                <div className="mono text-[11.5px] text-dim">{s.escHoraEntrada} → {s.escHoraSaida}{overnight ? " +1" : ""}{s.escTipo ? ` · ${s.escTipo}` : ""}</div>
              </div>
              <div className="flex flex-none gap-1">
                <IconBtn title="Editar" onClick={() => abrir(s, "edit")}><Pencil size={14} /></IconBtn>
                <IconBtn title="Substituir" onClick={() => abrir(s, "sub")}><Repeat size={14} /></IconBtn>
                <IconBtn title="Excluir" danger onClick={() => abrir(s, "excluir")}><Trash2 size={14} /></IconBtn>
              </div>
            </div>

            {s.escSubDeUsuarioId && (
              <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-warn-bg px-2.5 py-1.5 text-[11px] text-warn">
                <Repeat size={12} className="mt-0.5 flex-none" />
                <span>Substituiu <b>{nomePorId[s.escSubDeUsuarioId] || `Usuário ${s.escSubDeUsuarioId}`}</b>{s.escSubMotivo ? ` · ${s.escSubMotivo}` : ""}</span>
              </div>
            )}

            {/* Editar */}
            {aberto && acao.tipo === "edit" && (
              <div className="mt-2.5 rounded-lg border border-border bg-panel p-3">
                <div className="grid grid-cols-3 gap-2">
                  <div><Lbl>Entrada</Lbl>
                    <Input type="time" value={edEntrada}
                           onChange={(e) => { const v = e.target.value; setEdEntrada(v); if (REGIMES[edTipo]) setEdSaida(calcSaida(v, REGIMES[edTipo].trabalho)); }} />
                  </div>
                  <div><Lbl>Saída</Lbl><Input type="time" value={edSaida} onChange={(e) => setEdSaida(e.target.value)} /></div>
                  <div><Lbl>Regime</Lbl>
                    <Select value={edTipo}
                            onChange={(e) => { const v = e.target.value; setEdTipo(v); if (REGIMES[v] && edEntrada) setEdSaida(calcSaida(edEntrada, REGIMES[v].trabalho)); }}>
                      <option value="">—</option>
                      {Object.keys(REGIMES).map((t) => <option key={t} value={t}>{t}</option>)}
                    </Select>
                  </div>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <Btn onClick={() => confirmarEdit(s.escId)}>Salvar</Btn>
                  <Btn variant="ghost" onClick={fechar}>Cancelar</Btn>
                </div>
              </div>
            )}

            {/* Substituir */}
            {aberto && acao.tipo === "sub" && (
              <div className="mt-2.5 rounded-lg border border-border bg-panel p-3">
                <Lbl>Substituir por</Lbl>
                <Select value={novoId} onChange={(e) => setNovoId(e.target.value)}>
                  <option value="">Selecione o enfermeiro…</option>
                  {disponiveis.map((v) => <option key={v.ptcUsuarioId} value={v.ptcUsuarioId}>{nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}</option>)}
                </Select>
                {disponiveis.length === 0 && <p className="mt-1 text-[11px] text-faint">Os demais enfermeiros já têm plantão neste dia.</p>}
                <div className="mt-2"><Lbl>Motivo</Lbl><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ex.: atestado, troca de plantão" /></div>
                <div className="mt-2.5 flex gap-2">
                  <Btn onClick={() => confirmarSub(s.escId)} disabled={!novoId}>Confirmar substituição</Btn>
                  <Btn variant="ghost" onClick={fechar}>Cancelar</Btn>
                </div>
              </div>
            )}

            {/* Excluir com motivo */}
            {aberto && acao.tipo === "excluir" && (
              <div className="mt-2.5 rounded-lg border border-danger p-3" style={{ background: "var(--danger-bg)" }}>
                <Lbl>Motivo da exclusão</Lbl>
                <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ex.: enfermeiro desligado, erro de lançamento" />
                <div className="mt-2.5 flex gap-2">
                  <Btn variant="danger" onClick={() => confirmarExcluir(s.escId)}>Excluir plantão</Btn>
                  <Btn variant="ghost" onClick={fechar}>Cancelar</Btn>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Excluídos neste dia */}
      {exclusoes.length > 0 && (
        <div className="rounded-[12px] border border-hair bg-panel2 p-3">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-faint">Plantões excluídos neste dia</div>
          <div className="space-y-1.5">
            {exclusoes.map((x) => (
              <div key={x.exclId} className="flex items-start gap-2 text-[11.5px] text-dim">
                <Trash2 size={12} className="mt-0.5 flex-none text-danger" />
                <span><b className="text-text">{nomePorId[x.exclUsuarioId] || `Usuário ${x.exclUsuarioId}`}</b>
                  {x.exclHoraEntrada ? <span className="mono"> {x.exclHoraEntrada}→{x.exclHoraSaida}</span> : null}
                  {x.exclMotivo ? ` · ${x.exclMotivo}` : " · sem motivo"}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ title, danger, onClick, children }) {
  return (
    <button title={title} onClick={onClick}
            className={`grid h-7 w-7 place-items-center rounded-lg border border-border bg-panel transition hover:bg-panel3 ${danger ? "text-faint hover:text-danger" : "text-dim hover:text-text"}`}>
      {children}
    </button>
  );
}

function DiaDetalhe({ ehHoje, dataYmd, ...props }) {
  return (
    <div>
      <div className="mb-2 text-[12px] font-semibold text-dim">
        {parseYmd(dataYmd).toLocaleDateString("pt-BR", { weekday: "long" })}{ehHoje ? " · hoje" : ""}
      </div>
      <DiaShifts {...props} />
    </div>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
