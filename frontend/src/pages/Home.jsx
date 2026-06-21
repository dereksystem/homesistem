import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

export default function Home() {
  const { usuario } = useAuth();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-800">
          Olá, {usuario?.usuNome?.split(" ")[0]} 👋
        </h2>
        <p className="text-sm text-gray-500">O que você quer fazer?</p>
      </div>

      <Link
        to="/scanner"
        className="flex items-center gap-4 rounded-2xl bg-brand-600 p-5 text-white shadow"
      >
        <div className="rounded-xl bg-white/20 p-3">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
            <path d="M3 12h18" />
          </svg>
        </div>
        <div>
          <p className="font-semibold">Bipar medicamento</p>
          <p className="text-sm opacity-90">Leia o código de barras pela câmera</p>
        </div>
      </Link>

      <div className="grid grid-cols-2 gap-4">
        <CardAcao titulo="Pedidos" descricao="Solicitar itens" to="/pedidos" />
        <CardAcao titulo="Histórico" descricao="Em breve" to="/pedidos" />
      </div>
    </div>
  );
}

function CardAcao({ titulo, descricao, to }) {
  return (
    <Link to={to} className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="font-semibold text-gray-800">{titulo}</p>
      <p className="text-xs text-gray-500">{descricao}</p>
    </Link>
  );
}
