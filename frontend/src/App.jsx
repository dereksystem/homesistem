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
import Alertas from "./pages/enfermeiro/Alertas.jsx";
import RegistrarPerda from "./pages/enfermeiro/RegistrarPerda.jsx";
import RetirarVencidos from "./pages/enfermeiro/RetirarVencidos.jsx";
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
import CadastroEstoqueApoio from "./pages/admin/cadastros/CadastroEstoqueApoio.jsx";
import CadastroLotes from "./pages/admin/cadastros/CadastroLotes.jsx";
import CadastroFornecedores from "./pages/admin/cadastros/CadastroFornecedores.jsx";
import CadastroUsuarios from "./pages/admin/cadastros/CadastroUsuarios.jsx";
import ConfigGrupos from "./pages/admin/config/ConfigGrupos.jsx";
import ConfigLog from "./pages/admin/config/ConfigLog.jsx";
import ConfigPainel from "./pages/admin/config/ConfigPainel.jsx";

export default function App() {
  const { ambiente, carregando } = useAuth();

  // Enquanto o /me não responde, `ambiente` é indefinido e nenhuma rota do
  // painel existe ainda — qualquer URL cairia no catch-all abaixo e seria
  // trocada por "/" com replace, destruindo o endereço antes da sessão ficar
  // pronta. Era por isso que abrir /relatorios direto, recarregar a página ou
  // usar um favorito sempre terminava no Dashboard.
  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[13px] text-dim">
        Carregando…
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {ambiente === "ADMINISTRATIVO" ? (
        // ----- Painel administrativo (desktop) -----
        <>
          {/* Monitor de requisições: tela cheia, sem o menu lateral. */}
          <Route path="/painel" element={<ProtectedRoute><Kanban /></ProtectedRoute>} />
          <Route element={<ProtectedRoute><DesktopLayout /></ProtectedRoute>}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/importar-xml" element={<ImportarXML />} />
          <Route path="/entrada-manual" element={<EntradaManual />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/estoque" element={<EstoqueAdmin />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/cadastros" element={<CadastrosHome />} />
          <Route path="/cadastros/pacientes" element={<CadastroPacientes />} />
          <Route path="/cadastros/produtos" element={<CadastroProdutos />} />
          <Route path="/cadastros/unidades" element={<CadastroEstoqueApoio tipo="unidade" />} />
          <Route path="/cadastros/formas" element={<CadastroEstoqueApoio tipo="forma" />} />
          <Route path="/cadastros/fabricantes" element={<CadastroEstoqueApoio tipo="fabricante" />} />
          <Route path="/cadastros/grupos" element={<CadastroEstoqueApoio tipo="grupo" />} />
          <Route path="/cadastros/subgrupos" element={<CadastroEstoqueApoio tipo="subgrupo" />} />
          <Route path="/cadastros/apoio" element={<CadastroApoio />} />
          <Route path="/cadastros/lotes" element={<CadastroLotes />} />
          <Route path="/cadastros/fornecedores" element={<CadastroFornecedores />} />
          <Route path="/cadastros/usuarios" element={<CadastroUsuarios />} />
          <Route path="/config/painel" element={<ConfigPainel />} />
          <Route path="/config/grupos" element={<ConfigGrupos />} />
          <Route path="/config/log" element={<ConfigLog />} />
          </Route>
        </>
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
            <Route path="/perdas" element={<RegistrarPerda />} />
            <Route path="/vencidos" element={<RetirarVencidos />} />
            <Route path="/receita" element={<CadastroReceita />} />
            <Route path="/pedidos/novo" element={<NovoPedido />} />
            <Route path="/pedidos/receber" element={<ReceberPedidos />} />
            <Route path="/pedidos/receber/:reqId" element={<ReceberPedido />} />
            <Route path="/pedidos/historico" element={<Historico />} />
            <Route path="/alertas" element={<Alertas />} />
            <Route path="/perfil" element={<PerfilEnfermeiro />} />
          </Route>
        </>
      )}

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
