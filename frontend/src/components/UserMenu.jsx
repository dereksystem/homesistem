import { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

const ROTULO_PERFIL = { ADMINISTRADOR: "Administrador", FARMACEUTICO: "Farmacêutico", ENFERMEIRO: "Enfermeiro" };

// Menu de usuário no topo (padrão web): avatar → nome, perfil e Sair.
export default function UserMenu() {
  const { usuario, logout } = useAuth();
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => ref.current && !ref.current.contains(e.target) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  const iniciais = (usuario?.usuNome || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setAberto((v) => !v)} title="Conta"
              className="flex h-[28px] items-center gap-1.5 rounded-[8px] pl-0.5 pr-2 text-text transition hover:bg-panel3">
        <span className="grid h-[22px] w-[22px] place-items-center rounded-md bg-accent text-[10.5px] font-bold text-white">{iniciais}</span>
        <span className="hidden text-[12px] font-semibold sm:block">{usuario?.usuNome?.split(" ")[0]}</span>
      </button>

      {aberto && (
        <div className="absolute right-0 top-[34px] z-[90] w-[220px] overflow-hidden rounded-[11px] border border-border bg-panel shadow-token">
          <div className="flex items-center gap-2.5 border-b border-hair px-3.5 py-3">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-accent text-[13px] font-bold text-white">{iniciais}</span>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold text-text">{usuario?.usuNome}</div>
              <div className="truncate text-[11px] text-faint">{ROTULO_PERFIL[usuario?.perfil] || usuario?.perfil}</div>
            </div>
          </div>
          <button onClick={logout}
                  className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[12.5px] font-semibold text-danger transition hover:bg-panel2">
            <LogOut size={15} strokeWidth={1.9} /> Sair
          </button>
        </div>
      )}
    </div>
  );
}
