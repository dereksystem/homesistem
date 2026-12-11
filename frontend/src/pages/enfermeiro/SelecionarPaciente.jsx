import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, LogOut } from "lucide-react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";

const iniciais = (nome) =>
  (nome || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export default function SelecionarPaciente() {
  const { setPaciente } = usePaciente();
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [pacientes, setPacientes] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api
      .get("/pacientes")
      .then((r) => {
        setPacientes(r.data);
        if (r.data.length === 1) escolher(r.data[0]);
      })
      .catch(() => { setPacientes([]); toast.error("Não foi possível carregar seus pacientes."); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function escolher(p) {
    setPaciente({ pacId: p.pacId, pacNome: p.pacNome });
    navigate("/", { replace: true });
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-bg">
      <header className="flex items-center justify-between px-5 pb-6 pt-5 text-white"
              style={{ background: "linear-gradient(140deg, var(--deep), var(--accent))" }}>
        <div>
          <div className="text-[11px] font-bold tracking-[0.08em] opacity-75">HOMECARE</div>
          <div className="mt-0.5 text-[19px] font-extrabold">Olá, {usuario?.usuNome?.split(" ")[0]}</div>
        </div>
        <button onClick={logout}
                className="flex items-center gap-1.5 rounded-[20px] bg-white/20 px-3 py-1.5 text-[11.5px] font-semibold">
          <LogOut size={13} /> sair
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5">
        <p className="mb-4 text-[12.5px] text-dim">Selecione o paciente que você vai atender:</p>

        {pacientes === null ? (
          <p className="text-[12.5px] text-dim">Carregando…</p>
        ) : pacientes.length === 0 ? (
          <div className="rounded-[16px] border border-border bg-panel p-6 text-center text-[12.5px] text-dim shadow-token">
            Você ainda não está vinculado a nenhum paciente. Procure a coordenação.
          </div>
        ) : (
          <div className="space-y-3">
            {pacientes.map((p) => (
              <button key={p.pacId} onClick={() => escolher(p)}
                      className="flex w-full items-center gap-3 rounded-[16px] border border-border bg-panel p-4 text-left shadow-token transition hover:border-accent">
                <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-mint text-[14px] font-bold text-accent">
                  {iniciais(p.pacNome)}
                </span>
                <div className="flex-1">
                  <p className="text-[14px] font-bold text-text">{p.pacNome}</p>
                  {p.pacDocumento && <p className="mono text-[11.5px] text-faint">{p.pacDocumento}</p>}
                </div>
                <ChevronRight size={18} className="text-faint" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
