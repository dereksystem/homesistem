import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";

export default function EstoquePaciente() {
  const { paciente } = usePaciente();
  const [estoque, setEstoque] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get(`/pacientes/${paciente.pacId}/estoque`)
      .then((r) => setEstoque(r.data))
      .catch(() => setErro("Não foi possível carregar o estoque."));
  }, [paciente.pacId]);

  if (erro) return <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>;
  if (!estoque) return <p className="text-gray-500">Carregando…</p>;

  const abaixo = estoque.itens.filter((i) => i.abaixo).length;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">Estoque do paciente</h1>
      <p className="text-sm text-gray-500">Medicamentos disponíveis na casa de {paciente.pacNome}.</p>

      {abaixo > 0 && (
        <div className="flex items-center justify-between rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          <span>{abaixo} item(ns) abaixo do mínimo.</span>
          <Link to="/pedidos/novo" className="font-semibold underline">Pedir reposição</Link>
        </div>
      )}

      {estoque.itens.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          Nenhum medicamento no estoque.
        </div>
      ) : (
        estoque.itens.map((it) => (
          <div key={it.produtoId} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-gray-800">{it.produtoNome}</p>
                {it.minimoSugerido != null && (
                  <p className="text-xs text-gray-500">mínimo sugerido: {it.minimoSugerido}</p>
                )}
              </div>
              <div className="text-right">
                <p className={`text-lg font-bold ${it.abaixo ? "text-amber-600" : "text-gray-800"}`}>
                  {it.total}
                </p>
                {it.abaixo && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    repor
                  </span>
                )}
              </div>
            </div>

            {it.lotes.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-gray-100 pt-2">
                {it.lotes.map((l, idx) => {
                  const vencido = l.diasParaVencer < 0;
                  const proximo = l.diasParaVencer >= 0 && l.diasParaVencer <= 30;
                  return (
                    <li key={idx} className="flex justify-between text-xs">
                      <span className="text-gray-600">
                        Lote {l.loteNumero} · {l.quantidade}
                      </span>
                      <span className={vencido ? "text-red-600" : proximo ? "text-amber-700" : "text-gray-500"}>
                        {new Date(l.validade + "T00:00:00").toLocaleDateString("pt-BR")}
                        {vencido ? " (vencido)" : proximo ? ` (${l.diasParaVencer}d)` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))
      )}
    </div>
  );
}
