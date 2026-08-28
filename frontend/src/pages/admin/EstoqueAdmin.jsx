import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import api from "../../api/client.js";
import { Card, EmptyState, PageHeader, Select, SkeletonList } from "../../components/ui.jsx";

const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString("pt-BR");

export default function EstoqueAdmin() {
  const [locais, setLocais] = useState([]);
  const [localId, setLocalId] = useState(null);
  const [saldo, setSaldo] = useState([]);
  const [alertas, setAlertas] = useState([]);
  const [carregandoSaldo, setCarregandoSaldo] = useState(true);

  useEffect(() => {
    api.get("/locais").then((r) => {
      setLocais(r.data);
      const central = r.data.find((l) => l.locTipo === "CENTRAL") || r.data[0];
      if (central) setLocalId(central.locId);
    });
    api.get("/estoque/alertas-validade", { params: { dias: 30 } }).then((r) => setAlertas(r.data));
  }, []);

  useEffect(() => {
    if (!localId) return;
    setCarregandoSaldo(true);
    api.get(`/estoque/saldo/${localId}`)
      .then((r) => setSaldo(r.data))
      .finally(() => setCarregandoSaldo(false));
  }, [localId]);

  const nomeLocal = useMemo(
    () => locais.find((l) => l.locId === localId)?.locNome,
    [locais, localId]
  );

  return (
    <div>
      <PageHeader title="Estoque" subtitle="Saldo por local e alertas de validade (FEFO)">
        <Select className="w-auto" value={localId || ""} onChange={(e) => setLocalId(Number(e.target.value))}>
          {locais.map((l) => (
            <option key={l.locId} value={l.locId}>{l.locNome} ({l.locTipo})</option>
          ))}
        </Select>
      </PageHeader>

      {carregandoSaldo ? (
        <div className="mb-3.5"><SkeletonList rows={6} /></div>
      ) : (
      <>
      {/* Mobile: cartões empilhados */}
      <div className="mb-3.5 space-y-2 sm:hidden">
        {saldo.length === 0 ? (
          <p className="px-1 py-3 text-center text-[12.5px] text-dim">Sem saldo em {nomeLocal}.</p>
        ) : saldo.map((s) => (
          <div key={s.loteId} className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-panel p-3 shadow-token">
            <div className="min-w-0">
              <div className="truncate font-semibold text-text">{s.produtoNome}</div>
              <div className="text-[11.5px] text-dim">Lote <span className="mono">{s.loteNumero}</span> · <span className="mono">{fmt(s.validade)}</span></div>
            </div>
            <span className="num font-bold text-text">{s.quantidade}</span>
          </div>
        ))}
      </div>

      {/* Desktop: tabela */}
      <Card className="mb-3.5 hidden sm:block">
        <div className="grid grid-cols-[1fr_120px_120px_110px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Produto</span><span>Lote</span><span className="text-right">Validade</span><span className="text-right">Quantidade</span>
        </div>
        {saldo.length === 0 ? (
          <p className="px-4 py-5 text-center text-[12.5px] text-dim">Sem saldo em {nomeLocal}.</p>
        ) : (
          saldo.map((s) => (
            <div key={s.loteId}
                 className="grid grid-cols-[1fr_120px_120px_110px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0 hover:bg-panel2">
              <span className="font-semibold text-text">{s.produtoNome}</span>
              <span className="mono text-dim">{s.loteNumero}</span>
              <span className="mono text-right text-dim">{fmt(s.validade)}</span>
              <span className="num text-right font-semibold text-text">{s.quantidade}</span>
            </div>
          ))
        )}
      </Card>
      </>
      )}

      <h2 className="mb-2 text-[13.5px] font-bold text-text">Alertas de validade (próximos 30 dias)</h2>
      {alertas.length === 0 ? (
        <EmptyState Icone={CheckCircle2} titulo="Nenhum lote vencendo"
                    descricao="Não há lotes com validade nos próximos 30 dias. Tudo sob controle." />
      ) : (
        <div className="space-y-2">
          {alertas.map((a) => {
            const venc = a.diasParaVencer < 0;
            const cor = venc ? "var(--danger)" : "var(--warn)";
            const bg = venc ? "var(--danger-bg)" : "var(--warn-bg)";
            return (
              <div key={a.loteId} className="flex items-center justify-between rounded-[10px] border p-3 text-[12.5px]"
                   style={{ borderColor: cor, background: bg, color: cor }}>
                <span className="flex items-center gap-2 font-medium">
                  <AlertTriangle size={15} strokeWidth={1.8} />
                  {a.produtoNome} — lote {a.loteNumero}
                </span>
                <span className="font-semibold">
                  {venc ? "vencido" : `vence em ${a.diasParaVencer}d`} · saldo {a.quantidade}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
