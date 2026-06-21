import { useEffect, useMemo, useState } from "react";
import api from "../../api/client.js";

export default function EstoqueAdmin() {
  const [locais, setLocais] = useState([]);
  const [localId, setLocalId] = useState(null);
  const [saldo, setSaldo] = useState([]);
  const [alertas, setAlertas] = useState([]);

  useEffect(() => {
    api.get("/locais").then((r) => {
      setLocais(r.data);
      const central = r.data.find((l) => l.locTipo === "CENTRAL") || r.data[0];
      if (central) setLocalId(central.locId);
    });
    api.get("/estoque/alertas-validade", { params: { dias: 30 } }).then((r) => setAlertas(r.data));
  }, []);

  useEffect(() => {
    if (localId) api.get(`/estoque/saldo/${localId}`).then((r) => setSaldo(r.data));
  }, [localId]);

  const nomeLocal = useMemo(
    () => locais.find((l) => l.locId === localId)?.locNome,
    [locais, localId]
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Estoque</h1>

      <div className="flex items-center gap-3">
        <label className="text-sm font-medium text-gray-700">Local:</label>
        <select
          value={localId || ""}
          onChange={(e) => setLocalId(Number(e.target.value))}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          {locais.map((l) => (
            <option key={l.locId} value={l.locId}>
              {l.locNome} ({l.locTipo})
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-2">Produto</th>
              <th className="px-4 py-2">Lote</th>
              <th className="px-4 py-2">Validade</th>
              <th className="px-4 py-2 text-right">Quantidade</th>
            </tr>
          </thead>
          <tbody>
            {saldo.length === 0 ? (
              <tr>
                <td colSpan="4" className="px-4 py-6 text-center text-gray-400">
                  Sem saldo em {nomeLocal}.
                </td>
              </tr>
            ) : (
              saldo.map((s) => (
                <tr key={s.loteId} className="border-t border-gray-100">
                  <td className="px-4 py-2 text-gray-800">{s.produtoNome}</td>
                  <td className="px-4 py-2 text-gray-600">{s.loteNumero}</td>
                  <td className="px-4 py-2 text-gray-600">
                    {new Date(s.validade + "T00:00:00").toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">{s.quantidade}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-gray-800">
          Alertas de validade (próximos 30 dias)
        </h2>
        {alertas.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-gray-500 shadow-sm">
            Nenhum lote vencendo em breve.
          </p>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => (
              <li
                key={a.loteId}
                className={`flex items-center justify-between rounded-xl p-3 text-sm shadow-sm ${
                  a.diasParaVencer < 0 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"
                }`}
              >
                <span>
                  {a.produtoNome} — lote {a.loteNumero}
                </span>
                <span className="font-medium">
                  {a.diasParaVencer < 0 ? "vencido" : `vence em ${a.diasParaVencer}d`} · saldo {a.quantidade}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
