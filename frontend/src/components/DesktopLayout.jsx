import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3, Boxes, FileUp, HeartPulse, KanbanSquare, LayoutDashboard, LogOut,
  Package, PackagePlus, Pill, ScrollText, ShieldCheck, ShoppingCart, Tags, Truck,
  UserCog, Users, Warehouse,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

// `modulo` controla a visibilidade pelo Grupo de Acesso (null = sempre visível).
const grupos = [
  { rotulo: null, modulo: null, itens: [{ to: "/", rotulo: "Início", fim: true, Icone: LayoutDashboard }] },
  { rotulo: null, modulo: "painel", itens: [{ to: "/painel", rotulo: "Painel", Icone: KanbanSquare }] },
  {
    rotulo: "Cadastro", modulo: "cadastro",
    itens: [
      { to: "/cadastros/pacientes", rotulo: "Pacientes", Icone: Users },
      { to: "/cadastros/usuarios", rotulo: "Usuários", Icone: UserCog },
      { to: "/cadastros/produtos", rotulo: "Produtos", Icone: Pill },
      { to: "/cadastros/apoio", rotulo: "Unidades e grupos", Icone: Tags },
      { to: "/cadastros/lotes", rotulo: "Lotes", Icone: Boxes },
      { to: "/cadastros/fornecedores", rotulo: "Fornecedores", Icone: Truck },
    ],
  },
  {
    rotulo: "Estoque", modulo: "estoque",
    itens: [
      { to: "/importar-xml", rotulo: "Entrada com XML", Icone: FileUp },
      { to: "/entrada-manual", rotulo: "Entrada manual", Icone: PackagePlus },
      { to: "/estoque", rotulo: "Saldo e validade", Icone: Warehouse },
    ],
  },
  {
    rotulo: "Movimentação", modulo: "movimentacao",
    itens: [{ to: "/compras", rotulo: "Pedidos de compra", Icone: ShoppingCart }],
  },
  { rotulo: null, modulo: "relatorios", itens: [{ to: "/relatorios", rotulo: "Relatórios", Icone: BarChart3 }] },
  {
    rotulo: "Configurações", modulo: "configuracoes",
    itens: [
      { to: "/config/grupos", rotulo: "Grupos de acesso", Icone: ShieldCheck },
      { to: "/config/log", rotulo: "Log de atividades", Icone: ScrollText },
    ],
  },
];

const ROTULO_PERFIL = { ADMINISTRADOR: "Administrador", FARMACEUTICO: "Farmacêutico" };

export default function DesktopLayout() {
  const { usuario, logout } = useAuth();
  const modulos = usuario?.modulos;
  const visiveis = grupos.filter((g) => !g.modulo || !modulos || modulos.includes(g.modulo));
  const iniciais = (usuario?.usuNome || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex h-full bg-slate-100">
      <aside className="flex w-64 flex-col bg-slate-900 text-slate-300">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-glow">
            <HeartPulse size={20} />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">HomeCare</span>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
          {visiveis.map((g, idx) => (
            <div key={idx}>
              {g.rotulo && (
                <p className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {g.rotulo}
                </p>
              )}
              {g.itens.map(({ to, rotulo, fim, Icone }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={fim}
                  className={({ isActive }) =>
                    `mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? "bg-brand-600 text-white shadow-glow"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`
                  }
                >
                  <Icone size={18} className="shrink-0" />
                  {rotulo}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="m-3 flex items-center gap-3 rounded-xl bg-white/5 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500/90 text-sm font-bold text-white">
            {iniciais}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{usuario?.usuNome}</p>
            <p className="truncate text-xs text-slate-400">{ROTULO_PERFIL[usuario?.perfil] || usuario?.perfil}</p>
          </div>
          <button onClick={logout} title="Sair" className="text-slate-400 transition hover:text-white">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
