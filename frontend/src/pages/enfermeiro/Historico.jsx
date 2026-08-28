import { useEffect, useMemo, useState } from "react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { Badge, statusReq } from "../../components/ui.jsx";

// Progresso e estágio por status (para a barra).
const PROGRESSO = {
  PEDIDO: { pct: 25, stage: "Solicitado" },
  SEPARADO: { pct: 45, stage: "Em separação" },
  ENVIADO: { pct: 70, stage: "Em rota" },
  ENTREGUE: { pct: 90, stage: "Entregue" },
  CONFIRMADO: { pct: 100, stage: "Concluída" },
  CONFIRMADO_COM_FALTA: { pct: 100, stage: "C/ falta" },
  RECUSADO: { pct: 100, stage: "Recusada" },
};

const ABAS = [
  { id: "todos", rotulo: "Todos" },
  { id: "abertos", rotulo: "Abertos" },
  { id: "entregues", rotulo: "Entregues" },
];

export default function Historico() {
  const { paciente } = usePaciente();
  const [pedidos, setPedidos] = useState(null);
  const [aba, setAba] = useState("todos");

  useEffect(() => {
    api
      .get("/requisicoes", { params: { paciente_id: paciente.pacId } })
      .then((r) => setPedidos(r.data))
      .catch(() => setPedidos([]));
  }, [paciente.pacId]);

  const filtrados = useMemo(() => {
    if (!pedidos) return [];
    const abertos = ["PEDIDO", "SEPARADO", "ENVIADO"];
    const entregues = ["ENTREGUE", "CONFIRMADO", "CONFIRMADO_COM_FALTA"];
    const lista = pedidos.filter((p) =>
      aba === "abertos" ? abertos.includes(p.reqStatus)
        : aba === "entregues" ? entregues.includes(p.reqStatus)
        : true
    );
    return [...lista].sort((a, b) => b.reqId - a.reqId);
  }, [pedidos, aba]);

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      <div className="mb-3.5 flex gap-2">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)}
                  className="rounded-[20px] px-3.5 py-1.5 text-[11.5px] font-semibold transition"
                  style={aba === a.id
                    ? { background: "var(--accent)", color: "#fff" }
                    : { background: "var(--panel)", color: "var(--dim)", border: "1px solid var(--border)" }}>
            {a.rotulo}
          </button>
        ))}
      </div>

      {pedidos === null ? (
        <p className="text-[12.5px] text-dim">Carregando…</p>
      ) : filtrados.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-border bg-panel p-8 text-center text-[13px] text-faint">
          Nenhum pedido nesta aba.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtrados.map((p) => {
            const s = statusReq(p.reqStatus, p.reqNivelUrgencia);
            const prog = PROGRESSO[p.reqStatus] || { pct: 0, stage: "" };
            const falta = p.itens.reduce((acc, i) => acc + (i.rqiFalta > 0 ? 1 : 0), 0);
            const recusado = p.reqStatus === "RECUSADO";
            return (
              <div key={p.reqId} className="rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
                <div className="flex items-center justify-between">
                  <span className="mono text-[13px] font-bold text-text">#{p.reqId}</span>
                  <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
                </div>
                <div className="mt-2 text-[14px] font-bold text-text">
                  {p.itens.length} {p.itens.length === 1 ? "item" : "itens"}
                  {falta > 0 && <span className="text-[12px] font-semibold text-warn"> · {falta} com falta</span>}
                </div>
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full rounded-full transition-all"
                         style={{ width: `${prog.pct}%`, background: recusado ? "var(--danger)" : "var(--accent)" }} />
                  </div>
                  <span className="text-[10.5px] font-bold text-dim">{prog.stage}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
