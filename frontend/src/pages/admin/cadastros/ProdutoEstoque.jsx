import { useEffect, useState } from "react";
import { AlertTriangle, Boxes, CalendarClock } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Card, ErrorMsg } from "../../../components/ui.jsx";

const fmtDia = (s) => (s ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "—");
const fmtDataHora = (s) => (s ? new Date(s.replace(" ", "T")).toLocaleString("pt-BR") : "—");

// Cor do lote pela validade/estoque.
function statusLote(l) {
  if (l.vencido && l.quantidade > 0) return { label: "VENCIDO", cor: "var(--danger)", bg: "var(--danger-bg)" };
  if (l.proximoVencimento) return { label: `${l.diasParaVencer}D`, cor: "var(--warn)", bg: "var(--warn-bg)" };
  if (l.quantidade <= 0) return { label: "ZERADO", cor: "var(--dim)", bg: "var(--panel3)" };
  return { label: "OK", cor: "var(--ok)", bg: "color-mix(in srgb, var(--ok) 14%, transparent)" };
}

export default function ProdutoEstoque({ proId }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api.get(`/produtos/${proId}/estoque`)
      .then((r) => setDados(r.data))
      .catch(() => setErro("Falha ao carregar o estoque."));
  }, [proId]);

  if (erro) return <ErrorMsg>{erro}</ErrorMsg>;
  if (!dados) return <p className="text-[12.5px] text-dim">Carregando…</p>;

  return (
    <div className="space-y-3.5">
      {/* Resumo */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Resumo Icone={Boxes} cor="var(--accent)" rotulo="Estoque total" valor={dados.estoqueTotal} />
        <Resumo Icone={CalendarClock} cor="#6366f1" rotulo="Última entrada" valor={fmtDataHora(dados.ultimaEntrada)} pequeno />
        <Resumo Icone={AlertTriangle} cor={dados.alertaVencimento > 0 ? "var(--warn)" : "var(--ok)"}
                rotulo="Lotes a vencer (30d)" valor={dados.alertaVencimento} />
      </div>

      {/* Alerta de vencimento */}
      {dados.alertaVencimento > 0 && (
        <div className="flex items-center gap-2.5 rounded-[11px] border-l-4 border-warn p-3.5" style={{ background: "var(--warn-bg)" }}>
          <AlertTriangle size={18} className="text-warn" />
          <span className="text-[12.5px] font-semibold text-warn">
            {dados.alertaVencimento} lote(s) com estoque vencendo em até 30 dias — destacados no topo da lista.
          </span>
        </div>
      )}

      {/* Mobile: cartões empilhados */}
      <div className="space-y-2 sm:hidden">
        {dados.lotes.length === 0 ? (
          <p className="px-1 py-3 text-[12.5px] text-dim">Nenhum lote cadastrado para este produto.</p>
        ) : dados.lotes.map((l) => {
          const s = statusLote(l);
          const alerta = l.proximoVencimento || (l.vencido && l.quantidade > 0);
          return (
            <div key={l.loteId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token"
                 style={alerta ? { background: s.bg, borderColor: s.cor } : undefined}>
              <div className="flex items-center justify-between gap-2">
                <span className="mono font-semibold text-text">{l.loteNumero}</span>
                <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-dim">
                <span>Validade <span className="mono" style={{ color: s.cor }}>{fmtDia(l.validade)}</span></span>
                <span>Entrada <span className="mono">{fmtDia(l.dataEntrada)}</span></span>
                <span>Qtd <b className="num text-text">{l.quantidade}</b></span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop: grid de lotes */}
      <Card className="hidden sm:block">
        <div className="overflow-x-auto">
        <div className="min-w-[560px]">
        <div className="grid grid-cols-[1fr_110px_110px_90px_90px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Lote</span><span className="text-right">Validade</span><span className="text-right">Entrada</span><span className="text-right">Qtd.</span><span className="text-right">Status</span>
        </div>
        {dados.lotes.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nenhum lote cadastrado para este produto.</p>
        ) : (
          dados.lotes.map((l) => {
            const s = statusLote(l);
            const alerta = l.proximoVencimento || (l.vencido && l.quantidade > 0);
            return (
              <div key={l.loteId}
                   className="grid grid-cols-[1fr_110px_110px_90px_90px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0"
                   style={alerta ? { background: s.bg } : undefined}>
                <span className="mono font-semibold text-text">{l.loteNumero}</span>
                <span className="mono text-right" style={{ color: s.cor }}>{fmtDia(l.validade)}</span>
                <span className="mono text-right text-dim">{fmtDia(l.dataEntrada)}</span>
                <span className="num text-right font-semibold text-text">{l.quantidade}</span>
                <span className="text-right"><Badge cor={s.cor} bg={s.bg}>{s.label}</Badge></span>
              </div>
            );
          })
        )}
        </div>
        </div>
      </Card>
    </div>
  );
}

function Resumo({ Icone, cor, rotulo, valor, pequeno }) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px]"
            style={{ color: cor, background: `color-mix(in srgb, ${cor} 14%, transparent)` }}>
        <Icone size={19} strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-dim">{rotulo}</div>
        <div className={`num font-extrabold text-text ${pequeno ? "text-[12.5px] leading-tight" : "text-[20px]"}`}>{valor}</div>
      </div>
    </Card>
  );
}
