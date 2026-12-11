import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, Check } from "lucide-react";
import { useAlerts } from "../alerts/AlertsContext.jsx";

// Sino de notificações da Coordenação. Os alertas vêm do AlertsContext
// (uma única conexão WebSocket compartilhada com o Dashboard).
export default function NotificationsBell() {
  const { alertas, aoVivo, marcarLido } = useAlerts();
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => ref.current && !ref.current.contains(e.target) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  const cor = (tipo) =>
    tipo === "EMERGENCIA"
      ? { cor: "var(--danger)", bg: "var(--danger-bg)" }
      : { cor: "var(--warn)", bg: "var(--warn-bg)" };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setAberto((v) => !v)}
        title="Notificações"
        aria-label="Notificações"
        className="relative grid h-[30px] w-[30px] place-items-center rounded-[7px] text-dim transition hover:bg-panel3 hover:text-text"
      >
        <Bell size={18} strokeWidth={1.8} />
        {alertas.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[15px] min-w-[15px] place-items-center rounded-full border-[1.5px] border-panel bg-danger px-[3px] text-[9px] font-bold leading-none text-white">
            {alertas.length > 9 ? "9+" : alertas.length}
          </span>
        )}
      </button>

      {aberto && (
        <div className="absolute right-0 top-[38px] z-50 w-[320px] overflow-hidden rounded-[11px] border border-border bg-panel shadow-token">
          <div className="flex items-center justify-between border-b border-hair px-3.5 py-2.5">
            <span className="flex items-center gap-2 text-[12.5px] font-bold text-text">
              Notificações
              {aoVivo === "ao-vivo" && <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-ok" />}
              {aoVivo === "reconectando" && <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-warn" />}
              {/* Sem este aviso, backend fora do ar = tela calma — a falha silenciosa do design. */}
              {aoVivo === "offline" && (
                <span className="text-[10.5px] font-bold text-danger">sem conexão</span>
              )}
            </span>
            <span className="text-[11px] text-faint">{alertas.length} não lida(s)</span>
          </div>

          <div className="max-h-[360px] overflow-y-auto">
            {alertas.length === 0 ? (
              <p className="px-3.5 py-6 text-center text-[12.5px] text-dim">Nenhum alerta pendente.</p>
            ) : (
              alertas.map((a) => {
                const c = cor(a.aleTipo);
                return (
                  <div key={a.aleId} className="flex gap-2.5 border-b border-hair px-3.5 py-2.5 last:border-b-0">
                    <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-lg" style={{ color: c.cor, background: c.bg }}>
                      <AlertTriangle size={14} strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.05em]" style={{ color: c.cor, background: c.bg }}>
                        {a.aleTipo}
                      </span>
                      <p className="mt-1 text-[12px] leading-[1.4] text-text">{a.aleMensagem}</p>
                    </div>
                    <button onClick={() => marcarLido(a.aleId)} title="Marcar como lido" aria-label="Marcar alerta como lido"
                            className="self-start rounded text-faint transition hover:text-ok focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                      <Check size={15} strokeWidth={2} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            onClick={() => { setAberto(false); navigate("/"); }}
            className="block w-full border-t border-hair py-2 text-center text-[11.5px] font-semibold text-accent transition hover:bg-panel2"
          >
            Ver no dashboard
          </button>
        </div>
      )}
    </div>
  );
}
