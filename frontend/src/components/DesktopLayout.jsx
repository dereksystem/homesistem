import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

const itens = [
  { to: "/", rotulo: "Dashboard", fim: true },
  { to: "/kanban", rotulo: "Pedidos (Kanban)" },
  { to: "/importar-xml", rotulo: "Importar NF-e" },
  { to: "/compras", rotulo: "Compras" },
  { to: "/estoque", rotulo: "Estoque" },
];

const ROTULO_PERFIL = {
  ADMINISTRADOR: "Administrador",
  FARMACEUTICO: "Farmacêutico",
};

export default function DesktopLayout() {
  const { usuario, logout } = useAuth();

  return (
    <div className="flex h-full bg-gray-100">
      {/* Sidebar */}
      <aside className="flex w-60 flex-col bg-brand-700 text-white">
        <div className="px-5 py-5 text-xl font-bold">HomeCare</div>
        <nav className="flex-1 space-y-1 px-3">
          {itens.map(({ to, rotulo, fim }) => (
            <NavLink
              key={to}
              to={to}
              end={fim}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? "bg-white/20" : "text-white/80 hover:bg-white/10"
                }`
              }
            >
              {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-sm">
          <p className="font-semibold">{usuario?.usuNome}</p>
          <p className="text-white/70">{ROTULO_PERFIL[usuario?.perfil] || usuario?.perfil}</p>
          <button onClick={logout} className="mt-2 text-white/80 underline hover:text-white">
            Sair
          </button>
        </div>
      </aside>

      {/* Conteúdo */}
      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
