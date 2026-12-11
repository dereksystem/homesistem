import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import api from "../../api/client.js";

// Cores do ícone/título por tipo de alerta.
function corAlerta(tipo) {
  if (tipo === "EMERGENCIA") return { cor: "var(--danger)", bg: "var(--danger-bg)" };
  return { cor: "var(--warn)", bg: "var(--warn-bg)" };
}

export default function Alertas() {
  const [alertas, setAlertas] = useState(null);

  useEffect(() => {
    api
      .get("/alertas", { params: { apenas_nao_lidos: true } })
      .then((r) => setAlertas(r.data))
      .catch(() => setAlertas([])); // enfermeiro sem permissão → sem alertas
  }, []);

  async function marcarLido(id) {
    try {
      await api.put(`/alertas/${id}/lido`);
    } catch { /* ignora */ }
    setAlertas((x) => (x || []).filter((a) => a.aleId !== id));
  }

  const lista = alertas || [];

  return (
    <div className="min-h-full p-3.5 pb-5 animate-[fadein_.2s_ease]"
         style={{ background: "linear-gradient(180deg, var(--deep), var(--deep))" }}>
      <div className="px-1 pb-3.5 pt-0.5 text-white">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold opacity-80">
          <span className="h-[7px] w-[7px] animate-livedot rounded-full" style={{ background: "#7ee0b3" }} />
          {lista.length} alertas da coordenação
        </div>
      </div>

      {alertas === null ? (
        <p className="px-1 text-[12.5px] text-white/70">Carregando…</p>
      ) : lista.length === 0 ? (
        <div className="rounded-[16px] bg-white/12 p-7 text-center text-[13px] text-white/80">
          Tudo em dia. Nenhum alerta novo.
        </div>
      ) : (
        <div className="space-y-3">
          {lista.map((a) => {
            const c = corAlerta(a.aleTipo);
            return (
              <div key={a.aleId} className="rounded-[18px] bg-panel p-3.5"
                   style={{ boxShadow: "0 10px 24px -12px rgba(0,0,0,.4)" }}>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px]"
                        style={{ color: c.cor, background: c.bg }}>
                    <AlertTriangle size={16} strokeWidth={1.9} />
                  </span>
                  <div className="flex-1">
                    <div className="text-[11px] font-extrabold tracking-[0.04em]" style={{ color: c.cor }}>{a.aleTipo}</div>
                    <div className="text-[10.5px] text-faint">HomeCare</div>
                  </div>
                </div>
                <div className="mt-2.5 text-[13.5px] font-medium leading-[1.45] text-text">{a.aleMensagem}</div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => marcarLido(a.aleId)}
                          className="flex-1 rounded-[10px] bg-accent py-2.5 text-[12.5px] font-bold text-white">
                    Marcar lido
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
