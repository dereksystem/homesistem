import { useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import {
  Boxes, ChevronRight, ClipboardList, History, Home, Menu, PackageCheck,
  Pill, ShoppingCart, User, UserCircle2, X,
} from "lucide-react";
import { usePaciente } from "../patient/PatientContext.jsx";

const MENU = [
  { to: "/", rotulo: "Início", Icone: Home },
  { to: "/administracao", rotulo: "Administrar medicamento", Icone: Pill },
  { to: "/estoque", rotulo: "Estoque do paciente", Icone: Boxes },
  { to: "/receita", rotulo: "Cadastro de receita", Icone: ClipboardList },
  { secao: "Pedido" },
  { to: "/pedidos/novo", rotulo: "Realizar pedido", Icone: ShoppingCart },
  { to: "/pedidos/receber", rotulo: "Receber pedidos", Icone: PackageCheck },
  { to: "/pedidos/historico", rotulo: "Histórico de pedidos", Icone: History },
  { secao: "Conta" },
  { to: "/perfil", rotulo: "Perfil", Icone: User },
];

export default function EnfermeiroLayout() {
  const { paciente } = usePaciente();
  const navigate = useNavigate();
  const [menuAberto, setMenuAberto] = useState(false);

  if (!paciente) return <Navigate to="/selecionar-paciente" replace />;

  function ir(rota) {
    setMenuAberto(false);
    navigate(rota);
  }

  return (
    <div className="relative mx-auto flex h-full max-w-md flex-col bg-slate-100">
      {/* Cabeçalho com gradiente */}
      <header className="rounded-b-3xl bg-gradient-to-br from-brand-700 to-brand-600 px-5 pb-5 pt-4 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight">HomeCare</span>
          <button onClick={() => ir("/selecionar-paciente")}
                  className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur transition hover:bg-white/25">
            trocar paciente
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20">
            <UserCircle2 size={22} />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-white/70">Paciente</p>
            <p className="font-semibold leading-tight">{paciente.pacNome}</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-28">
        <Outlet />
      </main>

      {/* FAB inferior esquerdo */}
      <button
        onClick={() => setMenuAberto((v) => !v)}
        aria-label="Menu"
        className="fixed bottom-6 left-6 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 text-white shadow-glow ring-4 ring-brand-500/20 transition active:scale-95"
      >
        {menuAberto ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Menu (bottom sheet) */}
      {menuAberto && (
        <>
          <div className="fixed inset-0 z-20 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMenuAberto(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md rounded-t-3xl bg-white p-4 shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200" />
            {MENU.map((item, i) =>
              item.secao ? (
                <p key={i} className="px-1 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {item.secao}
                </p>
              ) : (
                <button
                  key={item.to}
                  onClick={() => ir(item.to)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-slate-700 transition hover:bg-slate-50"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <item.Icone size={18} />
                  </span>
                  <span className="flex-1 font-medium">{item.rotulo}</span>
                  <ChevronRight size={18} className="text-slate-300" />
                </button>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
}
