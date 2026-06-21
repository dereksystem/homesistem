import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

export default function ProtectedRoute({ children }) {
  const { autenticado, carregando } = useAuth();
  const location = useLocation();

  if (carregando) {
    return (
      <div className="flex h-full items-center justify-center text-gray-500">
        Carregando…
      </div>
    );
  }
  if (!autenticado) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}
