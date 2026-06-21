import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Layout from "./components/Layout.jsx";
import DesktopLayout from "./components/DesktopLayout.jsx";
import Login from "./pages/Login.jsx";
// Mobile (Enfermeiro)
import Home from "./pages/Home.jsx";
import Scanner from "./pages/Scanner.jsx";
import Pedidos from "./pages/Pedidos.jsx";
import Perfil from "./pages/Perfil.jsx";
// Desktop (Administrativo)
import Dashboard from "./pages/admin/Dashboard.jsx";
import Kanban from "./pages/admin/Kanban.jsx";
import ImportarXML from "./pages/admin/ImportarXML.jsx";
import Compras from "./pages/admin/Compras.jsx";
import EstoqueAdmin from "./pages/admin/EstoqueAdmin.jsx";

export default function App() {
  const { ambiente } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {ambiente === "ADMINISTRATIVO" ? (
        // ----- Painel administrativo (desktop) -----
        <Route
          element={
            <ProtectedRoute>
              <DesktopLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/kanban" element={<Kanban />} />
          <Route path="/importar-xml" element={<ImportarXML />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/estoque" element={<EstoqueAdmin />} />
        </Route>
      ) : (
        // ----- App do enfermeiro (mobile PWA) -----
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Home />} />
          <Route path="/scanner" element={<Scanner />} />
          <Route path="/pedidos" element={<Pedidos />} />
          <Route path="/perfil" element={<Perfil />} />
        </Route>
      )}

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
