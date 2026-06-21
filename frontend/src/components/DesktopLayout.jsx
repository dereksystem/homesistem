import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

// Estrutura de menu agrupada conforme o diagrama administrativo.
// `modulo` controla a visibilidade pelo Grupo de Acesso (null = sempre visível).
const grupos = [
  {
    rotulo: null,
    modulo: null,
    itens: [{ to: "/", rotulo: "Início", fim: true }],
  },
  {
    rotulo: null,
    modulo: "painel",
    itens: [{ to: "/painel", rotulo: "Painel" }],
  },
  {
    rotulo: "Cadastro",
    modulo: "cadastro",
    itens: [
      { to: "/cadastros/pacientes", rotulo: "Pacientes" },
      { to: "/cadastros/usuarios", rotulo: "Usuários" },
      { to: "/cadastros/produtos", rotulo: "Produtos" },
      { to: "/cadastros/apoio", rotulo: "Unidades, marcas e grupos" },
      { to: "/cadastros/lotes", rotulo: "Lotes" },
      { to: "/cadastros/fornecedores", rotulo: "Fornecedores" },
    ],
  },
  {
    rotulo: "Estoque",
    modulo: "estoque",
    itens: [
      { to: "/importar-xml", rotulo: "Entrada com XML" },
      { to: "/entrada-manual", rotulo: "Entrada manual" },
      { to: "/estoque", rotulo: "Saldo e validade" },
    ],
  },
  {
    rotulo: "Movimentação",
    modulo: "movimentacao",
    itens: [{ to: "/compras", rotulo: "Pedidos de compra" }],
  },
  {
    rotulo: null,
    modulo: "relatorios",
    itens: [{ to: "/relatorios", rotulo: "Relatórios" }],
  },
  {
    rotulo: "Configurações",
    modulo: "configuracoes",
    itens: [
      { to: "/config/grupos", rotulo: "Grupos de acesso" },
      { to: "/config/log", rotulo: "Log de atividades" },
    ],
  },
];

const ROTULO_PERFIL = { ADMINISTRADOR: "Administrador", FARMACEUTICO: "Farmacêutico" };

export default function DesktopLayout() {
  const { usuario, logout } = useAuth();
  const modulos = usuario?.modulos;
  // null = sempre visível; senão depende do módulo liberado no Grupo de Acesso.
  const visiveis = grupos.filter((g) => !g.modulo || !modulos || modulos.includes(g.modulo));

  return (
    <div className="flex h-full bg-gray-100">
      <aside className="flex w-64 flex-col bg-brand-700 text-white">
        <div className="px-5 py-5 text-xl font-bold">HomeCare</div>
        <nav className="flex-1 space-y-3 overflow-y-auto px-3 pb-4">
          {visiveis.map((g, idx) => (
            <div key={idx}>
              {g.rotulo && (
                <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-white/50">
                  {g.rotulo}
                </p>
              )}
              {g.itens.map(({ to, rotulo, fim }) => (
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
            </div>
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

      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
