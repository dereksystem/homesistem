import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import DesktopLayout from "./components/DesktopLayout.jsx";
import EnfermeiroLayout from "./components/EnfermeiroLayout.jsx";
import Login from "./pages/Login.jsx";
// Enfermeiro (mobile, centrado no paciente)
import SelecionarPaciente from "./pages/enfermeiro/SelecionarPaciente.jsx";
import HomePaciente from "./pages/enfermeiro/HomePaciente.jsx";
import CadastroReceita from "./pages/enfermeiro/CadastroReceita.jsx";
import NovoPedido from "./pages/enfermeiro/NovoPedido.jsx";
import EstoquePaciente from "./pages/enfermeiro/EstoquePaciente.jsx";
import AdministrarMedicamento from "./pages/enfermeiro/AdministrarMedicamento.jsx";
import ReceberPedidos from "./pages/enfermeiro/ReceberPedidos.jsx";
import ReceberPedido from "./pages/enfermeiro/ReceberPedido.jsx";
import Historico from "./pages/enfermeiro/Historico.jsx";
import PerfilEnfermeiro from "./pages/enfermeiro/PerfilEnfermeiro.jsx";
// Desktop (Administrativo)
import Dashboard from "./pages/admin/Dashboard.jsx";
import Kanban from "./pages/admin/Kanban.jsx";
import ImportarXML from "./pages/admin/ImportarXML.jsx";
import Compras from "./pages/admin/Compras.jsx";
import EstoqueAdmin from "./pages/admin/EstoqueAdmin.jsx";
import Relatorios from "./pages/admin/Relatorios.jsx";
import EntradaManual from "./pages/admin/EntradaManual.jsx";
import CadastrosHome from "./pages/admin/cadastros/CadastrosHome.jsx";
import CadastroPacientes from "./pages/admin/cadastros/CadastroPacientes.jsx";
import CadastroProdutos from "./pages/admin/cadastros/CadastroProdutos.jsx";
import CadastroApoio from "./pages/admin/cadastros/CadastroApoio.jsx";
import CadastroLotes from "./pages/admin/cadastros/CadastroLotes.jsx";
import CadastroFornecedores from "./pages/admin/cadastros/CadastroFornecedores.jsx";
import CadastroUsuarios from "./pages/admin/cadastros/CadastroUsuarios.jsx";
import ConfigGrupos from "./pages/admin/config/ConfigGrupos.jsx";
import ConfigLog from "./pages/admin/config/ConfigLog.jsx";

export default function App() {
  const { ambiente } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {ambiente === "ADMINISTRATIVO" ? (
        // ----- Painel administrativo (desktop) -----
        <Route element={<ProtectedRoute><DesktopLayout /></ProtectedRoute>}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/painel" element={<Kanban />} />
          <Route path="/importar-xml" element={<ImportarXML />} />
          <Route path="/entrada-manual" element={<EntradaManual />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/estoque" element={<EstoqueAdmin />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/cadastros" element={<CadastrosHome />} />
          <Route path="/cadastros/pacientes" element={<CadastroPacientes />} />
          <Route path="/cadastros/produtos" element={<CadastroProdutos />} />
          <Route path="/cadastros/apoio" element={<CadastroApoio />} />
          <Route path="/cadastros/lotes" element={<CadastroLotes />} />
          <Route path="/cadastros/fornecedores" element={<CadastroFornecedores />} />
          <Route path="/cadastros/usuarios" element={<CadastroUsuarios />} />
          <Route path="/config/grupos" element={<ConfigGrupos />} />
          <Route path="/config/log" element={<ConfigLog />} />
        </Route>
      ) : (
        // ----- App do enfermeiro (mobile, por paciente) -----
        <>
          <Route
            path="/selecionar-paciente"
            element={<ProtectedRoute><SelecionarPaciente /></ProtectedRoute>}
          />
          <Route element={<ProtectedRoute><EnfermeiroLayout /></ProtectedRoute>}>
            <Route path="/" element={<HomePaciente />} />
            <Route path="/estoque" element={<EstoquePaciente />} />
            <Route path="/administracao" element={<AdministrarMedicamento />} />
            <Route path="/receita" element={<CadastroReceita />} />
            <Route path="/pedidos/novo" element={<NovoPedido />} />
            <Route path="/pedidos/receber" element={<ReceberPedidos />} />
            <Route path="/pedidos/receber/:reqId" element={<ReceberPedido />} />
            <Route path="/pedidos/historico" element={<Historico />} />
            <Route path="/perfil" element={<PerfilEnfermeiro />} />
          </Route>
        </>
      )}

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
