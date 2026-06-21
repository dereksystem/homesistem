import { useEffect, useMemo, useState } from "react";
import api from "../../api/client.js";

// Colunas do kanban e os status que cada uma agrupa.
const COLUNAS = [
  { titulo: "Novos pedidos", status: ["PEDIDO"], cor: "border-gray-300" },
  { titulo: "Em trânsito", status: ["ENVIADO"], cor: "border-blue-300" },
  { titulo: "Entregues", status: ["ENTREGUE"], cor: "border-indigo-300" },
  { titulo: "Concluídos", status: ["CONFIRMADO", "CONFIRMADO_COM_FALTA"], cor: "border-green-300" },
];

const URGENCIA_COR = {
  EMERGENCIA: "bg-red-100 text-red-700",
  RAPIDO: "bg-amber-100 text-amber-800",
  PADRAO: "bg-gray-100 text-gray-600",
};

export default function Kanban() {
  const [requisicoes, setRequisicoes] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [erro, setErro] = useState("");

  const pacPorId = useMemo(
    () => Object.fromEntries(pacientes.map((p) => [p.pacId, p.pacNome])),
    [pacientes]
  );
  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  async function carregar() {
    const [r, p, pr] = await Promise.all([
      api.get("/requisicoes"),
      api.get("/pacientes"),
      api.get("/produtos"),
    ]);
    setRequisicoes(r.data);
    setPacientes(p.data);
    setProdutos(pr.data);
  }

  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar requisições."));
  }, []);

  async function separar(id) {
    setErro("");
    try {
      await api.post(`/requisicoes/${id}/enviar`);
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao separar/enviar.");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-800">Pedidos — Kanban</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUNAS.map((col) => {
          const cards = requisicoes.filter((r) => col.status.includes(r.reqStatus));
          return (
            <div key={col.titulo} className={`rounded-2xl border-t-4 bg-white p-3 shadow-sm ${col.cor}`}>
              <div className="mb-3 flex items-center justify-between">
                <span className="font-semibold text-gray-700">{col.titulo}</span>
                <span className="rounded-full bg-gray-100 px-2 text-sm text-gray-500">
                  {cards.length}
                </span>
              </div>
              <div className="space-y-3">
                {cards.map((req) => (
                  <CardReq
                    key={req.reqId}
                    req={req}
                    paciente={pacPorId[req.reqPacienteId]}
                    prodPorId={prodPorId}
                    onSeparar={() => separar(req.reqId)}
                  />
                ))}
                {cards.length === 0 && <p className="text-xs text-gray-400">Vazio</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CardReq({ req, paciente, prodPorId, onSeparar }) {
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-800">#{req.reqId}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${URGENCIA_COR[req.reqNivelUrgencia]}`}>
          {req.reqNivelUrgencia}
        </span>
      </div>
      <p className="mb-2 text-xs text-gray-500">{paciente || `Paciente ${req.reqPacienteId}`}</p>
      <ul className="mb-2 space-y-0.5 text-xs text-gray-600">
        {req.itens.map((it) => (
          <li key={it.rqiId} className="flex justify-between">
            <span className="truncate">{prodPorId[it.rqiProdutoId] || `Prod ${it.rqiProdutoId}`}</span>
            <span className="ml-2 shrink-0">
              {it.rqiQtdeAtendida > 0 ? `${it.rqiQtdeAtendida}/` : ""}
              {it.rqiQtdeSolicitada}
              {it.rqiFalta > 0 && <span className="text-amber-600"> (−{it.rqiFalta})</span>}
            </span>
          </li>
        ))}
      </ul>
      {req.reqStatus === "PEDIDO" && (
        <button
          onClick={onSeparar}
          className="w-full rounded-lg bg-brand-600 py-1.5 text-xs font-semibold text-white"
        >
          Separar e enviar (FEFO)
        </button>
      )}
    </div>
  );
}
