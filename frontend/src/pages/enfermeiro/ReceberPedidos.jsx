import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, PackageCheck } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { Badge, statusReq } from "../../components/ui.jsx";

export default function ReceberPedidos() {
  const { paciente } = usePaciente();
  const [pedidos, setPedidos] = useState(null);

  useEffect(() => {
    api
      .get("/requisicoes", { params: { paciente_id: paciente.pacId } })
      .then((r) => setPedidos(r.data.filter((p) => ["ENVIADO", "ENTREGUE"].includes(p.reqStatus))))
      .catch(() => setPedidos([]));
  }, [paciente.pacId]);

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      <p className="mb-3.5 text-[12.5px] text-dim">Pedidos a caminho ou prontos para conferir no recebimento.</p>
      {pedidos === null ? (
        <p className="text-[12.5px] text-dim">Carregando…</p>
      ) : pedidos.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-border bg-panel p-8 text-center text-[13px] text-faint">
          Nenhum pedido aguardando recebimento.
        </div>
      ) : (
        <div className="space-y-2.5">
          {pedidos.map((p) => {
            const s = statusReq(p.reqStatus, p.reqNivelUrgencia);
            return (
              <Link key={p.reqId} to={`/pedidos/receber/${p.reqId}`}
                    className="block rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
                <div className="flex items-center gap-3">
                  <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-mint text-accent">
                    <PackageCheck size={22} strokeWidth={1.7} />
                  </span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="mono text-[13px] font-bold text-text">#{p.reqId}</span>
                      <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
                    </div>
                    <div className="mt-1 text-[13px] font-semibold text-text">{p.itens.length} itens</div>
                  </div>
                  <ChevronRight size={18} className="text-faint" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
