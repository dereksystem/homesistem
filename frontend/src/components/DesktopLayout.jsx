import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Heart, Menu, Moon, PanelLeft, PanelTop, Plus, Sun,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../theme.js";
import { useLayoutMode } from "../layoutMode.js";
import { leafByPath } from "../menu.js";
import Sidebar from "./Sidebar.jsx";
import TopbarNav from "./TopbarNav.jsx";
import NotificationsBell from "./NotificationsBell.jsx";
import CommandPalette from "./CommandPalette.jsx";
import PageInfoButton from "./PageInfoButton.jsx";
import UserMenu from "./UserMenu.jsx";

export default function DesktopLayout() {
  const { usuario } = useAuth();
  const { escuro, alternar: alternarTema } = useTheme();
  const { topo, alternar: alternarLayout } = useLayoutMode();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menuAberto, setMenuAberto] = useState(false);

  // Fecha o drawer ao trocar de rota (mobile).
  useEffect(() => setMenuAberto(false), [pathname]);

  const atual = leafByPath(pathname, usuario?.modulos);
  const areaRotulo = atual?.areaRotulo;
  const telaRotulo = atual?.rotulo || "Início";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg">
      {/* ===== Title bar (Windows 11) ===== */}
      <div className="flex h-10 flex-none items-center justify-between border-b border-hair bg-titlebar pl-2 pr-0.5 sm:pl-[13px]">
        <div className="flex items-center gap-2">
          {/* Hambúrguer (só mobile) */}
          <button
            onClick={() => setMenuAberto(true)}
            className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[7px] text-dim transition hover:bg-panel3 hover:text-text lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu size={18} strokeWidth={1.9} />
          </button>
          <span className="grid h-[19px] w-[19px] place-items-center rounded-[5px] bg-accent text-white">
            <Heart size={11} strokeWidth={2.4} />
          </span>
          <span className="text-xs font-semibold text-text">HomeCare</span>
          <span className="hidden text-xs text-faint sm:inline">— Gestão de Estoque Domiciliar</span>
        </div>
        <div className="flex h-10 items-center gap-1.5 pr-2">
          <button
            onClick={alternarTema}
            title={escuro ? "Tema claro" : "Tema escuro"}
            className="grid h-[28px] w-[28px] place-items-center rounded-[8px] text-dim transition hover:bg-panel3 hover:text-text"
          >
            {escuro ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <span className="h-[18px] w-px bg-border" />
          <UserMenu />
        </div>
      </div>

      {/* ===== Barra no topo (modo topbar, só desktop) ===== */}
      {topo && (
        <div className="hidden lg:block">
          <TopbarNav usuario={usuario} />
        </div>
      )}

      {/* ===== Corpo ===== */}
      <div className="flex min-h-0 flex-1">
        {/* Sidebar fixa (desktop). No modo topbar ela some no desktop. */}
        {!topo && <Sidebar usuario={usuario} className="hidden lg:flex" />}

        {/* Drawer (mobile): sempre disponível, independente do modo. */}
        {menuAberto && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
            <div className="absolute left-0 top-0 h-full animate-drawerin">
              <Sidebar usuario={usuario} className="flex" onNavigate={() => setMenuAberto(false)} />
            </div>
          </div>
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Header compartilhado: breadcrumb + ações */}
          <div className="flex h-[50px] flex-none items-center justify-between gap-2 border-b border-hair bg-panel px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-[7px] text-[12.5px] text-faint">
              <button onClick={() => navigate("/")} className="hidden transition hover:text-text sm:inline">Operação</button>
              {areaRotulo && areaRotulo !== telaRotulo && (
                <>
                  <span className="hidden text-border sm:inline">/</span>
                  <button onClick={() => atual?.areaTo && navigate(atual.areaTo)} className="hidden transition hover:text-text sm:inline">
                    {areaRotulo}
                  </button>
                </>
              )}
              <span className="hidden text-border sm:inline">/</span>
              <span className="truncate font-semibold text-text">{telaRotulo}</span>
              <PageInfoButton area="admin" />
            </div>
            <div className="flex flex-none items-center gap-1.5 sm:gap-2.5">
              <span className="hidden items-center gap-1.5 text-[11.5px] font-semibold text-ok md:flex">
                <span className="h-1.5 w-1.5 animate-livedot rounded-full bg-ok" />
                Sincronizado
              </span>
              <NotificationsBell />
              <button
                onClick={alternarLayout}
                title={topo ? "Usar menu lateral" : "Usar barra no topo"}
                className="hidden h-[30px] w-[30px] place-items-center rounded-[7px] text-dim transition hover:bg-panel3 hover:text-text lg:grid"
              >
                {topo ? <PanelLeft size={17} strokeWidth={1.8} /> : <PanelTop size={17} strokeWidth={1.8} />}
              </button>
              <NavLink
                to="/painel"
                className="flex h-[30px] items-center gap-1.5 rounded-[7px] bg-accent px-2.5 text-xs font-semibold text-white transition hover:brightness-105 sm:px-3"
              >
                <Plus size={14} strokeWidth={2.2} /> <span className="hidden sm:inline">Nova requisição</span>
              </NavLink>
            </div>
          </div>

          <main className="flex-1 overflow-auto p-3 sm:p-5">
            <Outlet />
          </main>
        </div>
      </div>

      <CommandPalette />
    </div>
  );
}
