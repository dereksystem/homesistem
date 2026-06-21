import { useEffect, useState } from "react";
import api from "../../../api/client.js";

export default function ConfigLog() {
  const [logs, setLogs] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api.get("/logs", { params: { limite: 300 } })
      .then((r) => setLogs(r.data))
      .catch(() => setErro("Não foi possível carregar o log."));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-800">Log de atividades</h1>
      <p className="text-sm text-gray-500">
        Registro de todas as ações de escrita (quem, o quê e quando) — auditoria de perda/não envio.
      </p>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      {logs === null ? (
        <p className="text-gray-500">Carregando…</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2">Data/hora</th>
                <th className="px-4 py-2">Usuário</th>
                <th className="px-4 py-2">Ação</th>
                <th className="px-4 py-2">Recurso</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.logId} className="border-t border-gray-100">
                  <td className="px-4 py-2 text-gray-500">{new Date(l.dataHora).toLocaleString("pt-BR")}</td>
                  <td className="px-4 py-2 text-gray-800">{l.usuario || "—"}</td>
                  <td className="px-4 py-2 font-medium text-gray-700">{l.metodo}</td>
                  <td className="px-4 py-2 text-gray-600">{l.caminho}</td>
                  <td className={`px-4 py-2 ${l.status >= 400 ? "text-red-600" : "text-green-700"}`}>{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
