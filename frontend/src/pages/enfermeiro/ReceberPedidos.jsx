import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";

const ROTULO = { ENVIADO: "A caminho", ENTREGUE: "Entregue" };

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
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">Receber pedidos</h1>
      {pedidos === null ? (
        <p className="text-gray-500">Carregando…</p>
      ) : pedidos.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          Nenhum pedido para receber.
        </div>
      ) : (
        pedidos.map((p) => (
          <Link
            key={p.reqId}
            to={`/pedidos/receber/${p.reqId}`}
            className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm"
          >
            <div>
              <p className="font-semibold text-gray-800">Pedido #{p.reqId}</p>
              <p className="text-xs text-gray-500">
                {ROTULO[p.reqStatus] || p.reqStatus} · {p.itens.length} itens
              </p>
            </div>
            <span className="text-sm font-semibold text-brand-600">Abrir ›</span>
          </Link>
        ))
      )}
    </div>
  );
}
