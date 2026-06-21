import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

const itensNav = [
  { to: "/", rotulo: "Início", icone: IconeCasa, fim: true },
  { to: "/scanner", rotulo: "Scanner", icone: IconeScanner },
  { to: "/pedidos", rotulo: "Pedidos", icone: IconeCarrinho },
  { to: "/perfil", rotulo: "Perfil", icone: IconePerfil },
];

export default function Layout() {
  const { usuario } = useAuth();

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-gray-100">
      {/* Cabeçalho */}
      <header className="flex items-center justify-between bg-brand-600 px-4 py-3 text-white shadow">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold">HomeCare</span>
        </div>
        <span className="text-sm opacity-90">{usuario?.usuNome?.split(" ")[0]}</span>
      </header>

      {/* Conteúdo das páginas */}
      <main className="flex-1 overflow-y-auto p-4">
        <Outlet />
      </main>

      {/* Navegação inferior (mobile-first) */}
      <nav className="grid grid-cols-4 border-t border-gray-200 bg-white">
        {itensNav.map(({ to, rotulo, icone: Icone, fim }) => (
          <NavLink
            key={to}
            to={to}
            end={fim}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2 text-xs ${
                isActive ? "text-brand-600" : "text-gray-400"
              }`
            }
          >
            <Icone />
            {rotulo}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function IconeCasa() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" />
    </svg>
  );
}
function IconeScanner() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M3 12h18" />
    </svg>
  );
}
function IconeCarrinho() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
    </svg>
  );
}
function IconePerfil() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </svg>
  );
}
