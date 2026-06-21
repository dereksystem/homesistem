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
    <div className="mx-auto flex h-full max-w-md flex-col bg-gray-100">
      <header className="flex items-center justify-between bg-brand-600 px-4 py-3 text-white shadow">
        <span className="text-lg font-bold">HomeCare</span>
        <button onClick={logout} className="text-xs underline opacity-90">sair</button>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <h2 className="text-xl font-bold text-gray-800">Olá, {usuario?.usuNome?.split(" ")[0]}</h2>
        <p className="mb-4 text-sm text-gray-500">Selecione o paciente que você vai atender:</p>

        {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

        {pacientes === null ? (
          <p className="text-gray-500">Carregando…</p>
        ) : pacientes.length === 0 ? (
          <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
            Você ainda não está vinculado a nenhum paciente. Procure a coordenação.
          </div>
        ) : (
          <div className="space-y-3">
            {pacientes.map((p) => (
              <button
                key={p.pacId}
                onClick={() => escolher(p)}
                className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm"
              >
                <div>
                  <p className="font-semibold text-gray-800">{p.pacNome}</p>
                  {p.pacDocumento && <p className="text-xs text-gray-500">{p.pacDocumento}</p>}
                </div>
                <span className="text-brand-600">›</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
