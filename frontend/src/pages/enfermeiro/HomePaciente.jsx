import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";

const STATUS_ROTULO = {
  PEDIDO: "Aguardando separação",
  ENVIADO: "A caminho — receber",
  ENTREGUE: "Entregue — conferir",
};

export default function HomePaciente() {
  const { paciente } = usePaciente();
  const [resumo, setResumo] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get(`/pacientes/${paciente.pacId}/resumo`)
      .then((r) => setResumo(r.data))
      .catch(() => setErro("Não foi possível carregar o resumo."));
  }, [paciente.pacId]);

  if (erro) return <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>;
  if (!resumo) return <p className="text-gray-500">Carregando…</p>;

  const aReceber = resumo.pedidosAbertos.filter((p) => ["ENVIADO", "ENTREGUE"].includes(p.status));

  return (
    <div className="space-y-5">
      {/* Paciente */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-lg font-bold text-gray-800">{resumo.paciente.pacNome}</p>
        {resumo.paciente.pacDocumento && (
          <p className="text-sm text-gray-500">{resumo.paciente.pacDocumento}</p>
        )}
      </div>

      {/* Estoque baixo */}
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-gray-500">Verificação de estoque</h2>
        {resumo.estoqueBaixo.length === 0 ? (
          <div className="rounded-2xl bg-green-50 p-4 text-sm text-green-700">
            Estoque dos medicamentos em dia. ✅
          </div>
        ) : (
          <div className="space-y-2">
            {resumo.estoqueBaixo.map((i) => (
              <div key={i.produtoId} className="rounded-xl bg-amber-50 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-amber-900">{i.produtoNome}</span>
                  <span className="text-amber-700">saldo {i.saldo} / mín {i.minimoSugerido}</span>
                </div>
                <p className="text-xs text-amber-700">Sugerido repor: {i.sugestaoRepor}</p>
              </div>
            ))}
            <Link
              to="/pedidos/novo"
              className="block rounded-lg bg-brand-600 py-2 text-center text-sm font-semibold text-white"
            >
              Pedir reposição
            </Link>
          </div>
        )}
      </section>

      {/* Pedidos em aberto */}
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-gray-500">Pedidos em aberto</h2>
        {resumo.pedidosAbertos.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
            Nenhum pedido em aberto.
          </p>
        ) : (
          <div className="space-y-2">
            {resumo.pedidosAbertos.map((p) => {
              const aceitaReceber = ["ENVIADO", "ENTREGUE"].includes(p.status);
              const conteudo = (
                <div className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Pedido #{p.reqId}</p>
                    <p className="text-xs text-gray-500">
                      {STATUS_ROTULO[p.status] || p.status} · {p.itens} itens
                    </p>
                  </div>
                  {aceitaReceber && <span className="text-sm font-semibold text-brand-600">Receber ›</span>}
                </div>
              );
              return aceitaReceber ? (
                <Link key={p.reqId} to={`/pedidos/receber/${p.reqId}`}>{conteudo}</Link>
              ) : (
                <div key={p.reqId}>{conteudo}</div>
              );
            })}
          </div>
        )}
      </section>

      {aReceber.length > 0 && (
        <Link to="/pedidos/receber" className="block text-center text-sm text-brand-600 underline">
          Ver todos os pedidos a receber
        </Link>
      )}
    </div>
  );
}
