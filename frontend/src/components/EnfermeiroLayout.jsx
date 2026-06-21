import { useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { usePaciente } from "../patient/PatientContext.jsx";

export default function EnfermeiroLayout() {
  const { paciente } = usePaciente();
  const navigate = useNavigate();
  const [menuAberto, setMenuAberto] = useState(false);

  // Sem paciente selecionado, vai para a seleção.
  if (!paciente) return <Navigate to="/selecionar-paciente" replace />;

  function ir(rota) {
    setMenuAberto(false);
    navigate(rota);
  }

  return (
    <div className="relative mx-auto flex h-full max-w-md flex-col bg-gray-100">
      {/* Cabeçalho com o paciente ativo */}
      <header className="bg-brand-600 px-4 py-3 text-white shadow">
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold">HomeCare</span>
          <button onClick={() => ir("/selecionar-paciente")} className="text-xs underline opacity-90">
            trocar paciente
          </button>
        </div>
        <p className="mt-0.5 text-sm opacity-90">
          Paciente: <span className="font-semibold">{paciente.pacNome}</span>
        </p>
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-24">
        <Outlet />
      </main>

      {/* Botão flutuante (FAB) inferior esquerdo */}
      <button
        onClick={() => setMenuAberto((v) => !v)}
        aria-label="Menu"
        className="fixed bottom-5 left-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg"
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {menuAberto ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <>
              <path d="M3 6h18" /><path d="M3 12h18" /><path d="M3 18h18" />
            </>
          )}
        </svg>
      </button>

      {/* Menu (bottom sheet) */}
      {menuAberto && (
        <>
          <div className="fixed inset-0 z-20 bg-black/30" onClick={() => setMenuAberto(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md rounded-t-2xl bg-white p-4 shadow-2xl">
            <p className="mb-3 text-sm font-semibold text-gray-500">Menu</p>
            <ItemMenu titulo="Início" onClick={() => ir("/")} />
            <ItemMenu titulo="Administrar medicamento" onClick={() => ir("/administracao")} />
            <ItemMenu titulo="Estoque do paciente" onClick={() => ir("/estoque")} />
            <ItemMenu titulo="Cadastro de receita" onClick={() => ir("/receita")} />
            <p className="mt-3 px-1 text-xs font-semibold uppercase text-gray-400">Pedido</p>
            <ItemMenu titulo="Realizar pedido" onClick={() => ir("/pedidos/novo")} />
            <ItemMenu titulo="Receber pedidos" onClick={() => ir("/pedidos/receber")} />
            <ItemMenu titulo="Histórico de pedidos" onClick={() => ir("/pedidos/historico")} />
            <p className="mt-3 px-1 text-xs font-semibold uppercase text-gray-400">Conta</p>
            <ItemMenu titulo="Perfil" onClick={() => ir("/perfil")} />
          </div>
        </>
      )}
    </div>
  );
}

function ItemMenu({ titulo, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-gray-800 hover:bg-gray-50"
    >
      <span className="font-medium">{titulo}</span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}
