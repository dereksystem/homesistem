import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";

const STATUS = {
  PEDIDO: { rotulo: "Aguardando", cor: "bg-gray-100 text-gray-600" },
  ENVIADO: { rotulo: "A caminho", cor: "bg-blue-100 text-blue-700" },
  ENTREGUE: { rotulo: "Entregue", cor: "bg-indigo-100 text-indigo-700" },
  CONFIRMADO: { rotulo: "Confirmado", cor: "bg-green-100 text-green-700" },
  CONFIRMADO_COM_FALTA: { rotulo: "Confirmado c/ falta", cor: "bg-amber-100 text-amber-800" },
  RECUSADO: { rotulo: "Recusado", cor: "bg-red-100 text-red-700" },
};

export default function Historico() {
  const { paciente } = usePaciente();
  const [pedidos, setPedidos] = useState(null);

  useEffect(() => {
    api
      .get("/requisicoes", { params: { paciente_id: paciente.pacId } })
      .then((r) => setPedidos(r.data))
      .catch(() => setPedidos([]));
  }, [paciente.pacId]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">Histórico de pedidos</h1>
      {pedidos === null ? (
        <p className="text-gray-500">Carregando…</p>
      ) : pedidos.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          Nenhum pedido ainda.
        </div>
      ) : (
        pedidos.map((p) => {
          const st = STATUS[p.reqStatus] || { rotulo: p.reqStatus, cor: "bg-gray-100" };
          const falta = p.itens.reduce((s, i) => s + (i.rqiFalta > 0 ? 1 : 0), 0);
          return (
            <div key={p.reqId} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-800">Pedido #{p.reqId}</span>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${st.cor}`}>{st.rotulo}</span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {p.itens.length} itens
                {falta > 0 ? ` · ${falta} com falta` : ""}
                {p.reqNivelUrgencia !== "PADRAO" ? ` · ${p.reqNivelUrgencia}` : ""}
              </p>
            </div>
          );
        })
      )}
    </div>
  );
}
