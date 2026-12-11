import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import api from "../../../api/client.js";
import { Card, EmptyState, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");

export default function PerdasPaciente({ pacId }) {
  const [perdas, setPerdas] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.get(`/pacientes/${pacId}/perdas`)
      .then((r) => setPerdas(r.data))
      .catch(() => toast.error("Falha ao carregar as perdas."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacId]);

  return (
    <div className="space-y-3.5">
      <p className="text-[12.5px] text-dim">Perdas de dosagem lançadas pelo enfermeiro na casa do paciente.</p>

      {perdas === null ? (
        <SkeletonList rows={4} />
      ) : perdas.length === 0 ? (
        <EmptyState Icone={AlertTriangle} titulo="Nenhuma perda registrada"
                    descricao="As perdas de dosagem lançadas pelo enfermeiro aparecem aqui." />
      ) : (
        <Card>
          <div className="grid grid-cols-[1fr_90px_1fr_150px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
            <span>Medicamento</span><span className="text-right">Dosagem</span><span>Motivo</span><span>Lançado por · data</span>
          </div>
          {perdas.map((p) => (
            <div key={p.perId} className="grid grid-cols-[1fr_90px_1fr_150px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0">
              <span className="flex items-center gap-2 font-semibold text-text">
                <AlertTriangle size={14} className="text-warn" /> {p.produtoNome}
              </span>
              <span className="num text-right font-bold text-warn">{p.quantidade}</span>
              <span className="truncate text-dim">{p.motivo || "—"}</span>
              <span className="text-dim">{p.usuario || "—"} · <span className="mono">{fmt(p.data)}</span></span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
