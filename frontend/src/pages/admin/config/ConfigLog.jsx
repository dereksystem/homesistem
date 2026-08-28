import { useEffect, useState } from "react";
import api from "../../../api/client.js";
import { Card, PageHeader, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

export default function ConfigLog() {
  const [logs, setLogs] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.get("/logs", { params: { limite: 300 } })
      .then((r) => setLogs(r.data))
      .catch(() => toast.error("Não foi possível carregar o log."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cols = "150px 1fr 80px 1fr 70px";

  return (
    <div>
      <PageHeader title="Log de atividades" subtitle="Auditoria de todas as ações de escrita (quem, o quê e quando)" />

      {logs === null ? (
        <SkeletonList rows={8} />
      ) : (
        <>
        {/* Mobile: cartões empilhados */}
        <div className="space-y-2 sm:hidden">
          {logs.map((l) => (
            <div key={l.logId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token">
              <div className="flex items-center justify-between gap-2">
                <span className="mono truncate text-[12px] text-text"><b className="text-dim">{l.metodo}</b> {l.caminho}</span>
                <span className="num font-semibold" style={{ color: l.status >= 400 ? "var(--danger)" : "var(--ok)" }}>{l.status}</span>
              </div>
              <div className="mt-1 text-[11px] text-faint"><span className="mono">{new Date(l.dataHora).toLocaleString("pt-BR")}</span> · {l.usuario || "—"}</div>
            </div>
          ))}
        </div>

        {/* Desktop: tabela */}
        <Card className="hidden overflow-x-auto sm:block">
          <div className="grid border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint"
               style={{ gridTemplateColumns: cols, minWidth: 720 }}>
            <span>Data/hora</span><span>Usuário</span><span>Ação</span><span>Recurso</span><span className="text-right">Status</span>
          </div>
          <div style={{ minWidth: 720 }}>
            {logs.map((l) => (
              <div key={l.logId}
                   className="grid items-center border-b border-hair px-4 py-[9px] text-[12px] last:border-b-0 hover:bg-panel2"
                   style={{ gridTemplateColumns: cols }}>
                <span className="mono text-faint">{new Date(l.dataHora).toLocaleString("pt-BR")}</span>
                <span className="text-text">{l.usuario || "—"}</span>
                <span className="mono font-semibold text-dim">{l.metodo}</span>
                <span className="mono text-dim">{l.caminho}</span>
                <span className="num text-right font-semibold" style={{ color: l.status >= 400 ? "var(--danger)" : "var(--ok)" }}>
                  {l.status}
                </span>
              </div>
            ))}
          </div>
        </Card>
        </>
      )}
    </div>
  );
}
