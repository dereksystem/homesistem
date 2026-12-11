import { useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle, Bell, Boxes, ChevronRight, ClipboardList, History, Home, Menu, Moon,
  PackageCheck, PackageX, Pill, ShoppingCart, Sun, User,
} from "lucide-react";
import { usePaciente } from "../patient/PatientContext.jsx";
import { useTheme } from "../theme.js";
import PageInfoButton from "./PageInfoButton.jsx";

const MENU = [
  { to: "/", rotulo: "Início", Icone: Home, fim: true },
  { to: "/administracao", rotulo: "Administrar medicamento", Icone: Pill },
  { to: "/perdas", rotulo: "Registrar perda", Icone: AlertTriangle },
  { to: "/vencidos", rotulo: "Retirar vencidos", Icone: PackageX },
  { to: "/estoque", rotulo: "Estoque do paciente", Icone: Boxes },
  { to: "/receita", rotulo: "Cadastro de receita", Icone: ClipboardList },
  { secao: "Pedido" },
  { to: "/pedidos/novo", rotulo: "Realizar pedido", Icone: ShoppingCart },
  { to: "/pedidos/receber", rotulo: "Receber pedidos", Icone: PackageCheck },
  { to: "/pedidos/historico", rotulo: "Histórico de pedidos", Icone: History },
  { secao: "Conta" },
  { to: "/perfil", rotulo: "Perfil", Icone: User },
];

// Título da app bar por rota.
const TITULOS = {
  "/": "Início",
  "/administracao": "Administrar",
  "/perdas": "Registrar perda",
  "/vencidos": "Retirar vencidos",
  "/estoque": "Estoque do paciente",
  "/receita": "Receitas",
  "/pedidos/novo": "Realizar pedido",
  "/pedidos/receber": "Receber pedidos",
  "/pedidos/historico": "Histórico",
  "/perfil": "Perfil",
  "/alertas": "Alertas",
};

export default function EnfermeiroLayout() {
  const { paciente } = usePaciente();
  const { escuro, alternar } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);

  if (!paciente) return <Navigate to="/selecionar-paciente" replace />;

  function ir(rota) {
    setMenuAberto(false);
    navigate(rota);
  }

  const titulo = TITULOS[pathname] || (pathname.startsWith("/pedidos/receber/") ? "Receber pedido" : "HomeCare");
  const ativo = (to, fim) => (fim ? pathname === to : pathname.startsWith(to));

  return (
    <div className="relative mx-auto flex h-full max-w-md flex-col overflow-hidden bg-bg">
      {/* ===== App bar ===== */}
      <header className="flex h-[52px] flex-none items-center justify-between border-b border-hair bg-panel pl-2.5 pr-3">
        <div className="flex items-center gap-1.5">
          <button onClick={() => setMenuAberto(true)} aria-label="Menu"
                  className="grid h-[38px] w-[38px] place-items-center rounded-[11px] text-text transition hover:bg-panel3">
            <Menu size={20} strokeWidth={1.9} />
          </button>
          <span className="text-base font-extrabold text-text">{titulo}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <PageInfoButton area="enfermeiro" big />
          <button onClick={() => ir("/alertas")} aria-label="Alertas"
                  className="grid h-[38px] w-[38px] place-items-center rounded-[11px] text-text transition hover:bg-panel3">
            <Bell size={20} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {/* ===== Conteúdo ===== */}
      <main className="scr flex-1 overflow-y-auto">
        <Outlet />
      </main>

      {/* ===== Drawer (bottom sheet) ===== */}
      {menuAberto && (
        <div className="absolute inset-0 z-50">
          <div onClick={() => setMenuAberto(false)} className="absolute inset-0 z-0 animate-[fadein_.2s_ease]"
               style={{ background: "var(--over)" }} />
          <div className="absolute inset-x-0 bottom-0 top-7 z-10 flex animate-sheetin flex-col rounded-t-[26px] shadow-win"
               style={{ background: "var(--panel)" }}>
            <div className="mx-auto mb-1 mt-3 h-[5px] w-[42px] flex-none rounded-full bg-border" />
            <div className="scr flex-1 overflow-y-auto px-[18px] pb-6 pt-2">
              {MENU.map((item, i) =>
                item.secao ? (
                  <div key={i} className="px-1.5 pb-1.5 pt-4 text-[11.5px] font-bold tracking-[0.08em] text-faint">
                    {item.secao}
                  </div>
                ) : (
                  <button key={item.to} onClick={() => ir(item.to)}
                          className="mb-0.5 flex w-full items-center gap-3.5 rounded-[14px] p-2.5 text-left transition"
                          style={{ background: ativo(item.to, item.fim) ? "var(--mint)" : "transparent" }}>
                    <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[14px] text-accent"
                          style={{
                            background: "var(--mint)",
                            boxShadow: ativo(item.to, item.fim)
                              ? "inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 35%, transparent)" : "none",
                          }}>
                      <item.Icone size={22} strokeWidth={1.8} />
                    </span>
                    <span className="flex-1 text-base font-semibold text-text">{item.rotulo}</span>
                    <ChevronRight size={18} className="text-faint" />
                  </button>
                )
              )}

              <div className="px-1.5 pb-1.5 pt-4 text-[11.5px] font-bold tracking-[0.08em] text-faint">Aparência</div>
              <button onClick={alternar}
                      className="mb-0.5 flex w-full items-center gap-3.5 rounded-[14px] p-2.5 text-left transition hover:bg-panel2">
                <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[14px] bg-mint text-accent">
                  {escuro ? <Sun size={22} strokeWidth={1.8} /> : <Moon size={22} strokeWidth={1.8} />}
                </span>
                <span className="flex-1 text-base font-semibold text-text">Tema {escuro ? "claro" : "escuro"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
