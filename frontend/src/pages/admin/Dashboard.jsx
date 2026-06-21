import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/client.js";

export default function Dashboard() {
  const [resumo, setResumo] = useState(null);
  const [alertas, setAlertas] = useState([]);
  const [aoVivo, setAoVivo] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/dashboard/resumo"),
      api.get("/alertas", { params: { apenas_nao_lidos: true } }),
    ])
      .then(([r, a]) => {
        setResumo(r.data);
        setAlertas(a.data);
      })
      .catch(() => setErro("Não foi possível carregar o dashboard."));
  }, []);

  // Alertas em tempo real via WebSocket (emergência / confirmado com falta).
  useEffect(() => {
    const token = localStorage.getItem("homecare_token");
    if (!token) return;
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/api/v1/ws/alertas?token=${token}`);
    ws.onopen = () => setAoVivo(true);
    ws.onclose = () => setAoVivo(false);
    ws.onmessage = (ev) => {
      try {
        const alerta = JSON.parse(ev.data);
        setAlertas((atual) =>
          atual.some((a) => a.aleId === alerta.aleId) ? atual : [alerta, ...atual]
        );
      } catch {
        /* ignora */
      }
    };
    return () => ws.close();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card titulo="Itens na Farmácia" valor={resumo?.itensFarmacia} cor="text-brand-600" to="/estoque" />
        <Card titulo="Itens nas Casas" valor={resumo?.nasCasas} cor="text-indigo-600" to="/estoque" />
        <Card titulo="Em trânsito" valor={resumo?.emTransito} cor="text-blue-600" to="/painel" />
        <Card titulo="Pacientes" valor={resumo?.numPacientes} cor="text-gray-700" to="/cadastros/pacientes" />
        <Card titulo="Requisições abertas" valor={resumo?.requisicoesAbertas} cor="text-amber-600" to="/painel" />
        <Card titulo="Alertas não lidos" valor={resumo?.alertasNaoLidos} cor="text-red-600" />
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-gray-800">
          Alertas da Coordenação
          {aoVivo && (
            <span className="flex items-center gap-1 text-xs font-medium text-green-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" /> ao vivo
            </span>
          )}
        </h2>
        {alertas.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-sm text-gray-500 shadow-sm">
            Nenhum alerta pendente.
          </p>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => (
              <li
                key={a.aleId}
                className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm"
              >
                <div>
                  <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    {a.aleTipo}
                  </span>
                  <span className="text-sm text-gray-700">{a.aleMensagem}</span>
                </div>
                <button
                  onClick={() =>
                    api.put(`/alertas/${a.aleId}/lido`).then(() =>
                      setAlertas((x) => x.filter((y) => y.aleId !== a.aleId))
                    )
                  }
                  className="text-sm text-brand-600 hover:underline"
                >
                  marcar lido
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Card({ titulo, valor, cor, to }) {
  const conteudo = (
    <>
      <p className="text-sm text-gray-500">{titulo}</p>
      <p className={`mt-1 text-3xl font-bold ${cor}`}>
        {valor === undefined || valor === null ? "—" : valor}
      </p>
    </>
  );
  const classe = "block rounded-2xl bg-white p-5 shadow-sm";
  return to ? (
    <Link to={to} className={`${classe} transition hover:shadow`}>{conteudo}</Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}
