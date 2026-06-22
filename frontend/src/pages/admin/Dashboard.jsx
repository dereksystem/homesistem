import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, Bell, Home, PackageCheck, Truck, Users,
} from "lucide-react";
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
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Visão geral da operação</p>
      </div>
      {erro && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-100">{erro}</div>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card titulo="Itens na Farmácia" valor={resumo?.itensFarmacia} Icone={Home} cor="emerald" to="/estoque" />
        <Card titulo="Itens nas Casas" valor={resumo?.nasCasas} Icone={PackageCheck} cor="indigo" to="/estoque" />
        <Card titulo="Em trânsito" valor={resumo?.emTransito} Icone={Truck} cor="blue" to="/painel" />
        <Card titulo="Pacientes" valor={resumo?.numPacientes} Icone={Users} cor="slate" to="/cadastros/pacientes" />
        <Card titulo="Requisições abertas" valor={resumo?.requisicoesAbertas} Icone={PackageCheck} cor="amber" to="/painel" />
        <Card titulo="Alertas não lidos" valor={resumo?.alertasNaoLidos} Icone={Bell} cor="rose" />
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-800">
          Alertas da Coordenação
          {aoVivo && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> ao vivo
            </span>
          )}
        </h2>
        {alertas.length === 0 ? (
          <p className="card p-4 text-sm text-slate-500">Nenhum alerta pendente. 🎉</p>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => (
              <li key={a.aleId} className="card flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <AlertTriangle size={18} />
                  </span>
                  <div>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{a.aleTipo}</span>
                    <p className="mt-0.5 text-sm text-slate-700">{a.aleMensagem}</p>
                  </div>
                </div>
                <button
                  onClick={() =>
                    api.put(`/alertas/${a.aleId}/lido`).then(() =>
                      setAlertas((x) => x.filter((y) => y.aleId !== a.aleId))
                    )
                  }
                  className="shrink-0 text-sm font-medium text-brand-600 hover:underline"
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

const CORES = {
  emerald: "bg-emerald-50 text-emerald-600",
  indigo: "bg-indigo-50 text-indigo-600",
  blue: "bg-blue-50 text-blue-600",
  slate: "bg-slate-100 text-slate-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
};

function Card({ titulo, valor, cor, to, Icone }) {
  const conteudo = (
    <div className="flex items-center gap-4">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${CORES[cor]}`}>
        <Icone size={22} />
      </span>
      <div>
        <p className="text-sm text-slate-500">{titulo}</p>
        <p className="text-2xl font-bold text-slate-900">
          {valor === undefined || valor === null ? "—" : valor}
        </p>
      </div>
    </div>
  );
  return to ? (
    <Link to={to} className="card card-hover block p-5">{conteudo}</Link>
  ) : (
    <div className="card p-5">{conteudo}</div>
  );
}
