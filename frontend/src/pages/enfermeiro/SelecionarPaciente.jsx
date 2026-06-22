import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";

export default function SelecionarPaciente() {
  const { setPaciente } = usePaciente();
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [pacientes, setPacientes] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get("/pacientes")
      .then((r) => {
        setPacientes(r.data);
        // Se houver exatamente um paciente, seleciona automaticamente.
        if (r.data.length === 1) {
          escolher(r.data[0]);
        }
      })
      .catch(() => setErro("Não foi possível carregar seus pacientes."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function escolher(p) {
    setPaciente({ pacId: p.pacId, pacNome: p.pacNome });
    navigate("/", { replace: true });
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-slate-100">
      <header className="flex items-center justify-between rounded-b-3xl bg-gradient-to-br from-brand-700 to-brand-600 px-5 py-4 text-white shadow-lg">
        <span className="text-lg font-bold tracking-tight">HomeCare</span>
        <button onClick={logout} className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur transition hover:bg-white/25">
          sair
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Olá, {usuario?.usuNome?.split(" ")[0]}</h2>
        <p className="mb-5 text-sm text-slate-500">Selecione o paciente que você vai atender:</p>

        {erro && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-100">{erro}</div>}

        {pacientes === null ? (
          <p className="text-slate-500">Carregando…</p>
        ) : pacientes.length === 0 ? (
          <div className="card p-6 text-center text-slate-500">
            Você ainda não está vinculado a nenhum paciente. Procure a coordenação.
          </div>
        ) : (
          <div className="space-y-3">
            {pacientes.map((p) => {
              const ini = p.pacNome.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();
              return (
                <button
                  key={p.pacId}
                  onClick={() => escolher(p)}
                  className="card card-hover flex w-full items-center gap-3 p-4 text-left"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 font-bold text-brand-700">
                    {ini}
                  </span>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800">{p.pacNome}</p>
                    {p.pacDocumento && <p className="text-xs text-slate-500">{p.pacDocumento}</p>}
                  </div>
                  <span className="text-brand-500">›</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
