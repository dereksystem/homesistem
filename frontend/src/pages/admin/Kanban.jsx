import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardList, Heart, Home, PackageCheck, Truck, X } from "lucide-react";
import api from "../../api/client.js";
import { Badge, ErrorMsg, PageHeader } from "../../components/ui.jsx";
import PageInfoButton from "../../components/PageInfoButton.jsx";
import { useToast } from "../../components/Toast.jsx";
import { usePainelRefresh } from "../../painelConfig.js";

const SKY = "#0ea5e9";
const tint = (cor, pct = 14) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;
const CONCLUIDOS = ["CONFIRMADO", "CONFIRMADO_COM_FALTA", "RECUSADO"];

// Emergência ainda em aberto (precisa de ação).
const emergenciaAberta = (r) => r.reqNivelUrgencia === "EMERGENCIA" && !CONCLUIDOS.includes(r.reqStatus);

// Status do backend -> rótulo + cores do chip.
function infoStatus(r) {
  if (emergenciaAberta(r)) return { label: "EMERGÊNCIA", cor: "var(--danger)", bg: "var(--danger-bg)" };
  switch (r.reqStatus) {
    case "PEDIDO": return { label: "ABERTA", cor: "var(--accent)", bg: tint("var(--accent)") };
    case "SEPARADO": return { label: "SEPARAÇÃO", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "ENVIADO": return { label: "EM TRÂNSITO", cor: SKY, bg: tint(SKY) };
    case "ENTREGUE": return { label: "ENTREGUE", cor: "var(--ok)", bg: tint("var(--ok)") };
    case "CONFIRMADO": return { label: "CONFIRMADA", cor: "var(--ok)", bg: tint("var(--ok)") };
    case "CONFIRMADO_COM_FALTA": return { label: "C/ FALTA", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "RECUSADO": return { label: "RECUSADA", cor: "var(--danger)", bg: "var(--danger-bg)" };
    default: return { label: r.reqStatus, cor: "var(--dim)", bg: "var(--panel3)" };
  }
}

// Cor da listra de prioridade (4px à esquerda do card).
function corListra(r) {
  if (emergenciaAberta(r)) return "var(--danger)";
  switch (r.reqStatus) {
    case "PEDIDO": return "var(--accent)";
    case "SEPARADO": return "var(--warn)";
    case "ENVIADO": return SKY;
    default: return "var(--ok)";
  }
}

const COLUNAS = [
  { id: "abertas", titulo: "Abertas", sufixo: "requisições", Icone: ClipboardList, cor: "var(--accent)", status: ["PEDIDO"] },
  { id: "separacao", titulo: "Em separação", sufixo: "na farmácia", Icone: PackageCheck, cor: "var(--warn)", status: ["SEPARADO"] },
  { id: "transito", titulo: "Em trânsito", sufixo: "requisições", Icone: Truck, cor: SKY, status: ["ENVIADO"] },
  { id: "entregues", titulo: "Entregues", sufixo: "concluídas", Icone: CheckCircle2, cor: "var(--ok)", status: ["ENTREGUE", "CONFIRMADO", "CONFIRMADO_COM_FALTA"] },
];

const PESO = { EMERGENCIA: 0, RAPIDO: 1, PADRAO: 2 };
const ordenar = (lista) =>
  [...lista].sort((a, b) => (PESO[a.reqNivelUrgencia] - PESO[b.reqNivelUrgencia]) || (b.reqId - a.reqId));

export default function Kanban() {
  const navigate = useNavigate();
  const [requisicoes, setRequisicoes] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [sep, setSep] = useState(null);
  const [erro, setErro] = useState("");
  const toast = useToast();

  const pacPorId = useMemo(() => Object.fromEntries(pacientes.map((p) => [p.pacId, p.pacNome])), [pacientes]);
  const prodPorId = useMemo(() => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])), [produtos]);

  async function carregar() {
    const [r, p, pr] = await Promise.all([
      api.get("/requisicoes"), api.get("/pacientes"), api.get("/produtos"),
    ]);
    setRequisicoes(r.data); setPacientes(p.data); setProdutos(pr.data);
  }
  useEffect(() => { carregar().catch(() => setErro("Falha ao carregar requisições.")); }, []);

  // Atualização automática conforme a configuração (Configurações → Painel).
  const intervaloRefresh = usePainelRefresh();
  useEffect(() => {
    if (!intervaloRefresh) return;
    const id = setInterval(() => { carregar().catch(() => {}); }, intervaloRefresh * 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervaloRefresh]);

  async function acao(id, nome, msg) {
    setErro("");
    try {
      await api.post(`/requisicoes/${id}/${nome}`);
      await carregar(); setSep(null);
      if (msg) toast.success(msg);
    } catch (e) {
      const m = e.response?.data?.detail || "Falha na operação.";
      setErro(m); toast.error(m);
    }
  }

  const numEmergencias = useMemo(() => requisicoes.filter(emergenciaAberta).length, [requisicoes]);
  const porColuna = useMemo(() => {
    const m = {};
    for (const c of COLUNAS) m[c.id] = ordenar(requisicoes.filter((r) => c.status.includes(r.reqStatus)));
    return m;
  }, [requisicoes]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg">
      {/* Topo do monitor (sem menu lateral) */}
      <header className="flex h-14 flex-none items-center justify-between border-b border-hair bg-panel px-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-accent text-white">
            <Heart size={15} strokeWidth={2.4} />
          </span>
          <span className="text-[15px] font-extrabold text-accent">HomeCare</span>
          <span className="text-[13px] text-faint">— Monitor de Requisições</span>
        </div>
        <div className="flex items-center gap-3">
          <PageInfoButton area="admin" />
          <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ok">
            <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-ok" /> Sincronizado
            {intervaloRefresh > 0 && (
              <span className="font-medium text-faint">· atualiza a cada {intervaloRefresh}s</span>
            )}
          </span>
          <button onClick={() => navigate("/")}
                  className="flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-bold text-white transition hover:brightness-105">
            <Home size={16} strokeWidth={2.2} /> Voltar para o Início
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-5">
        <div className="mx-auto max-w-7xl">
      <PageHeader title="Requisições ativas" subtitle="Fila de separação · emergências primeiro" />

      <ErrorMsg>{erro}</ErrorMsg>

      {/* Banner de emergências */}
      {numEmergencias > 0 ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border-l-4 border-danger p-4"
             style={{ background: "var(--danger-bg)" }}>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-danger opacity-90">Requisições críticas</div>
            <div className="text-[26px] font-extrabold text-danger">{String(numEmergencias).padStart(2, "0")} {numEmergencias === 1 ? "Emergência" : "Emergências"}</div>
            <div className="text-[12.5px] text-danger opacity-80">Ação imediata necessária</div>
          </div>
          <span className="grid h-12 w-12 flex-none place-items-center rounded-full" style={{ background: "color-mix(in srgb, var(--danger) 22%, transparent)", color: "var(--danger)" }}>
            <AlertTriangle size={26} strokeWidth={2.2} />
          </span>
        </div>
      ) : (
        <div className="mb-4 flex items-center gap-2.5 rounded-[12px] border-l-4 border-ok p-3.5"
             style={{ background: "color-mix(in srgb, var(--ok) 10%, transparent)" }}>
          <CheckCircle2 size={20} className="text-ok" />
          <span className="text-[13px] font-semibold text-ok">Sem emergências em aberto. Tudo sob controle.</span>
        </div>
      )}

      {/* Resumo por etapa (contagem) */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {COLUNAS.map((col) => (
          <div key={col.id} className="flex items-center gap-2.5 rounded-[10px] border border-border bg-panel px-3 py-2">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-lg" style={{ color: col.cor, background: tint(col.cor) }}>
              <col.Icone size={16} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[10px] font-bold uppercase tracking-[0.05em] text-faint">{col.titulo}</div>
              <div className="num text-[18px] font-extrabold leading-none text-text">{(porColuna[col.id] || []).length}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Colunas de status */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS.map((col) => {
          const lista = porColuna[col.id] || [];
          return (
            <section key={col.id} className="overflow-hidden rounded-[12px] border border-border bg-panel">
              <header className="flex items-center gap-2.5 border-b border-hair bg-panel2 px-3.5 py-3">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-lg" style={{ color: col.cor, background: tint(col.cor) }}>
                  <col.Icone size={19} strokeWidth={1.9} />
                </span>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-faint">{col.titulo}</div>
                  <div className="text-[14px] font-bold text-text">{lista.length} {col.sufixo}</div>
                </div>
              </header>

              <div className="max-h-[60vh] space-y-2.5 overflow-y-auto p-3">
                {lista.length === 0 ? (
                  <p className="px-1 py-3 text-center text-[12px] text-faint">Nenhuma requisição.</p>
                ) : lista.map((r) => {
                  const s = infoStatus(r);
                  return (
                    <div key={r.reqId} className="relative overflow-hidden rounded-[10px] border border-border bg-panel">
                      <span className="absolute bottom-0 left-0 top-0 w-1" style={{ background: corListra(r) }} />
                      <div className="py-2.5 pl-3.5 pr-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="mono text-[12px] font-bold text-dim">#{r.reqId}</span>
                            <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
                          </div>
                          {r.reqStatus === "PEDIDO" && (
                            <button onClick={() => setSep(r)}
                                    className="h-7 flex-none rounded-md bg-accent px-3 text-[11.5px] font-bold text-white transition hover:brightness-105">Separar</button>
                          )}
                          {r.reqStatus === "SEPARADO" && (
                            <button onClick={() => acao(r.reqId, "enviar", `Requisição #${r.reqId} liberada para envio.`)}
                                    className="h-7 flex-none rounded-md border border-border bg-panel2 px-3 text-[11.5px] font-semibold text-text transition hover:bg-panel3">Liberar envio</button>
                          )}
                        </div>
                        <div className="mt-1.5 truncate text-[13px] font-bold text-text">
                          {pacPorId[r.reqPacienteId] || `Paciente ${r.reqPacienteId}`}
                        </div>
                        <div className="text-[11px] text-dim">{r.itens.length} {r.itens.length === 1 ? "item" : "itens"} · {r.reqNivelUrgencia.toLowerCase()}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Slideover: separar requisição */}
      {sep && (
        <div className="fixed inset-0 z-30">
          <div onClick={() => setSep(null)} className="absolute inset-0" style={{ background: "var(--over)" }} />
          <div className="absolute bottom-0 right-0 top-0 flex w-[460px] max-w-full animate-slidein flex-col border-l border-border bg-bg shadow-win">
            <div className="flex flex-none items-start justify-between border-b border-hair bg-panel px-[18px] py-4">
              <div>
                <div className="text-[17px] font-extrabold text-text">Separar requisição</div>
                <div className="mono mt-0.5 text-[12px] text-dim">#{sep.reqId} · {pacPorId[sep.reqPacienteId] || `Paciente ${sep.reqPacienteId}`}</div>
              </div>
              <button onClick={() => setSep(null)} className="grid h-[30px] w-[30px] place-items-center rounded-lg text-dim transition hover:bg-panel3"><X size={16} strokeWidth={1.8} /></button>
            </div>
            <div className="flex-1 overflow-auto px-[18px] py-4">
              <p className="mb-3 text-[12px] text-dim">A separação coleta os itens por validade mais próxima (FEFO). Confira os itens solicitados:</p>
              <div className="overflow-hidden rounded-[11px] border border-border bg-panel">
                <div className="grid grid-cols-[1fr_70px] border-b border-hair bg-panel2 px-3.5 py-2 text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
                  <span>Produto</span><span className="text-right">Qtd.</span>
                </div>
                {sep.itens.map((it) => (
                  <div key={it.rqiId} className="grid grid-cols-[1fr_70px] items-center border-b border-hair px-3.5 py-2.5 text-[12.5px] last:border-b-0">
                    <span className="font-semibold text-text">{prodPorId[it.rqiProdutoId] || `Produto ${it.rqiProdutoId}`}</span>
                    <span className="num text-right text-text">{it.rqiQtdeSolicitada}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-none gap-2.5 border-t border-hair bg-panel px-[18px] py-3.5">
              <button onClick={() => acao(sep.reqId, "separar", `Requisição #${sep.reqId} separada.`)}
                      className="h-9 flex-1 rounded-lg bg-accent text-[13px] font-bold text-white transition hover:brightness-105">Confirmar separação</button>
              <button onClick={() => setSep(null)}
                      className="h-9 flex-none rounded-lg border border-border bg-panel2 px-4 text-[13px] font-semibold text-text transition hover:bg-panel3">Cancelar</button>
            </div>
          </div>
        </div>
      )}

        </div>
      </main>
    </div>
  );
}
