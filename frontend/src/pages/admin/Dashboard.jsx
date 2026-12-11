import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, Bell, Boxes, Home, Truck, Users,
} from "lucide-react";
import api from "../../api/client.js";
import { useAlerts } from "../../alerts/AlertsContext.jsx";

// Cores fixas (fora do tema) para alguns KPIs/chips, conforme o design.
const INDIGO = "#6366f1";
const SKY = "#0ea5e9";

// color-mix para fundos suaves a partir de uma cor sólida.
const tint = (cor, pct = 13) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;

// Mapeia o status do backend para rótulo + cores do chip do design.
function chipStatus(req) {
  if (req.reqNivelUrgencia === "EMERGENCIA" &&
      !["CONFIRMADO", "CONFIRMADO_COM_FALTA", "RECUSADO"].includes(req.reqStatus)) {
    return { label: "EMERGÊNCIA", cor: "var(--danger)", bg: "var(--danger-bg)" };
  }
  switch (req.reqStatus) {
    case "PEDIDO": return { label: "PEDIDO", cor: "var(--accent)", bg: tint("var(--accent)", 14) };
    case "SEPARADO": return { label: "SEPARAÇÃO", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "ENVIADO": return { label: "EM TRÂNSITO", cor: SKY, bg: tint(SKY, 14) };
    case "ENTREGUE": return { label: "ENTREGUE", cor: "var(--ok)", bg: tint("var(--ok)", 14) };
    case "CONFIRMADO": return { label: "CONFIRMADO", cor: "var(--ok)", bg: tint("var(--ok)", 14) };
    case "CONFIRMADO_COM_FALTA": return { label: "C/ FALTA", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "RECUSADO": return { label: "RECUSADO", cor: "var(--danger)", bg: "var(--danger-bg)" };
    default: return { label: req.reqStatus, cor: "var(--dim)", bg: "var(--panel3)" };
  }
}

// Cores do ícone/badge de cada tipo de alerta.
function corAlerta(tipo) {
  if (tipo === "EMERGENCIA") return { cor: "var(--danger)", bg: "var(--danger-bg)" };
  return { cor: "var(--warn)", bg: "var(--warn-bg)" };
}

export default function Dashboard() {
  const [resumo, setResumo] = useState(null);
  const [reqs, setReqs] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [erro, setErro] = useState("");
  const { alertas, aoVivo, marcarLido } = useAlerts();

  const pacPorId = useMemo(
    () => Object.fromEntries(pacientes.map((p) => [p.pacId, p.pacNome])),
    [pacientes]
  );

  useEffect(() => {
    Promise.all([
      api.get("/dashboard/resumo"),
      api.get("/requisicoes"),
      api.get("/pacientes"),
    ])
      .then(([r, rq, pa]) => {
        setResumo(r.data);
        setReqs(rq.data);
        setPacientes(pa.data);
      })
      .catch(() => setErro("Não foi possível carregar o dashboard."));
  }, []);

  const recentes = useMemo(
    () => [...reqs].sort((a, b) => b.reqId - a.reqId).slice(0, 6),
    [reqs]
  );

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between">
        <div>
          <h1 className="text-[21px] font-extrabold tracking-[-0.02em] text-text">Dashboard</h1>
          <p className="mt-px text-[12.5px] text-dim">Visão geral da operação</p>
        </div>
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ok">
          <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-ok" /> ao vivo
        </span>
      </div>

      {erro && (
        <div className="mb-4 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{erro}</div>
      )}

      {/* ===== KPIs ===== */}
      <div className="mb-[18px] grid grid-cols-2 gap-[11px] sm:grid-cols-3 xl:grid-cols-6">
        <Kpi titulo="Itens na Farmácia" valor={resumo?.itensFarmacia} Icone={Home} cor="var(--accent)" to="/estoque" />
        <Kpi titulo="Itens nas Casas" valor={resumo?.nasCasas} Icone={Boxes} cor={INDIGO} to="/estoque" />
        <Kpi titulo="Em trânsito" valor={resumo?.emTransito} Icone={Truck} cor={SKY} to="/painel" />
        <Kpi titulo="Pacientes" valor={resumo?.numPacientes} Icone={Users} cor="var(--ok)" to="/cadastros/pacientes" />
        <Kpi titulo="Requisições abertas" valor={resumo?.requisicoesAbertas} Icone={Boxes} cor="var(--warn)" tintPct={100} bgVar="var(--warn-bg)" to="/painel" />
        <Kpi titulo="Alertas não lidos" valor={resumo?.alertasNaoLidos} Icone={Bell} cor="var(--danger)" tintPct={100} bgVar="var(--danger-bg)" />
      </div>

      {/* ===== Conteúdo ===== */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[1.55fr_1fr]">
        {/* Requisições recentes */}
        <section className="overflow-hidden rounded-[11px] border border-border bg-panel shadow-token">
          <div className="flex items-center justify-between border-b border-hair px-[15px] py-3">
            <span className="text-[13.5px] font-bold text-text">Requisições recentes</span>
            <Link to="/painel" className="text-[11.5px] font-semibold text-accent">ver todas</Link>
          </div>
          <div className="grid grid-cols-[54px_1fr_150px_56px] border-b border-hair px-[15px] py-2 text-[10.5px] font-bold uppercase tracking-[0.05em] text-faint">
            <span>Req.</span><span>Paciente / Unidade</span><span>Status</span>
            <span className="text-right">Itens</span>
          </div>
          {recentes.length === 0 ? (
            <p className="px-[15px] py-4 text-[12.5px] text-dim">Nenhuma requisição ainda.</p>
          ) : (
            recentes.map((r) => {
              const chip = chipStatus(r);
              return (
                <div
                  key={r.reqId}
                  className="grid grid-cols-[54px_1fr_150px_56px] items-center border-b border-hair px-[15px] py-[9px] text-[12.5px] last:border-b-0 hover:bg-panel2"
                >
                  <span className="mono text-dim">#{r.reqId}</span>
                  <span className="truncate font-semibold text-text">
                    {pacPorId[r.reqPacienteId] || `Paciente ${r.reqPacienteId}`}
                  </span>
                  <span>
                    <span
                      className="rounded-[5px] px-[7px] py-0.5 text-[9.5px] font-bold tracking-[0.04em]"
                      style={{ color: chip.cor, background: chip.bg }}
                    >
                      {chip.label}
                    </span>
                  </span>
                  <span className="num text-right font-semibold text-text">{r.itens?.length ?? 0}</span>
                </div>
              );
            })
          )}
        </section>

        {/* Alertas da Coordenação */}
        <section className="overflow-hidden rounded-[11px] border border-border bg-panel shadow-token">
          <div className="flex items-center gap-2 border-b border-hair px-[15px] py-3">
            <span className="text-[13.5px] font-bold text-text">Alertas da Coordenação</span>
            {aoVivo === "ao-vivo" && (
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-ok">
                <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-ok" /> ao vivo
              </span>
            )}
            {aoVivo === "reconectando" && (
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-warn">
                <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-warn" /> reconectando
              </span>
            )}
            {/* Backend fora do ar precisa aparecer: alerta que não chega é o defeito
                que esta entrega existe para corrigir. */}
            {aoVivo === "offline" && (
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-danger">
                <span className="h-1.5 w-1.5 rounded-full bg-danger" /> sem conexão
              </span>
            )}
          </div>
          {alertas.length === 0 ? (
            <p className="px-[15px] py-4 text-[12.5px] text-dim">Nenhum alerta pendente. 🎉</p>
          ) : (
            alertas.map((a) => {
              const c = corAlerta(a.aleTipo);
              return (
                <div key={a.aleId} className="flex gap-2.5 border-b border-hair px-[15px] py-3 last:border-b-0">
                  <span
                    className="grid h-[30px] w-[30px] flex-none place-items-center rounded-lg"
                    style={{ color: c.cor, background: c.bg }}
                  >
                    <AlertTriangle size={16} strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span
                      className="rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.05em]"
                      style={{ color: c.cor, background: c.bg }}
                    >
                      {a.aleTipo}
                    </span>
                    <p className="mt-[5px] text-xs leading-[1.4] text-text">{a.aleMensagem}</p>
                    <button
                      onClick={() => marcarLido(a.aleId)}
                      className="mt-1 text-[11px] font-semibold text-accent hover:underline"
                    >
                      marcar lido →
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}

function Kpi({ titulo, valor, Icone, cor, tintPct = 13, bgVar, to }) {
  const conteudo = (
    <>
      <div className="mb-[9px] flex items-center justify-between">
        <span
          className="grid h-[29px] w-[29px] place-items-center rounded-lg"
          style={{ color: cor, background: bgVar || `color-mix(in srgb, ${cor} ${tintPct}%, transparent)` }}
        >
          <Icone size={16} strokeWidth={1.8} />
        </span>
      </div>
      <div className="text-[11.5px] font-medium text-dim">{titulo}</div>
      <div className="num text-2xl font-extrabold text-text">
        {valor === undefined || valor === null ? "—" : valor}
      </div>
    </>
  );
  const cls = "block rounded-[10px] border border-border bg-panel p-3 shadow-token transition hover:border-accent";
  return to ? <Link to={to} className={cls}>{conteudo}</Link> : <div className={cls}>{conteudo}</div>;
}
