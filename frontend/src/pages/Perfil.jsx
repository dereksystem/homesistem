import { useAuth } from "../auth/AuthContext.jsx";

const ROTULO_PERFIL = {
  ADMINISTRADOR: "Administrador",
  FARMACEUTICO: "Farmacêutico",
  ENFERMEIRO: "Enfermeiro / Cuidador",
};

export default function Perfil() {
  const { usuario, logout } = useAuth();

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-gray-800">Perfil</h2>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <Linha rotulo="Nome" valor={usuario?.usuNome} />
        <Linha rotulo="E-mail" valor={usuario?.usuEmail} />
        <Linha rotulo="Perfil" valor={ROTULO_PERFIL[usuario?.perfil] || usuario?.perfil} />
      </div>

      <button
        onClick={logout}
        className="w-full rounded-lg border border-red-200 bg-red-50 py-2.5 font-semibold text-red-700"
      >
        Sair
      </button>
    </div>
  );
}

function Linha({ rotulo, valor }) {
  return (
    <div className="flex justify-between border-b border-gray-100 py-2 last:border-0">
      <span className="text-sm text-gray-500">{rotulo}</span>
      <span className="text-sm font-medium text-gray-800">{valor}</span>
    </div>
  );
}
