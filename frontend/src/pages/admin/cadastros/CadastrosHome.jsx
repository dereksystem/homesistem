import { Link } from "react-router-dom";

const itens = [
  { to: "/cadastros/pacientes", titulo: "Pacientes", desc: "Cadastro e vínculo de enfermeiros" },
  { to: "/cadastros/produtos", titulo: "Produtos", desc: "Medicamentos e materiais" },
  { to: "/cadastros/apoio", titulo: "Unidades, marcas e grupos", desc: "Tabelas de apoio do produto" },
  { to: "/cadastros/lotes", titulo: "Lotes", desc: "Controle de lote e validade" },
  { to: "/cadastros/fornecedores", titulo: "Fornecedores", desc: "Cadastro de fornecedores" },
  { to: "/cadastros/usuarios", titulo: "Usuários", desc: "Acesso e perfis (RBAC)" },
];

export default function CadastrosHome() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Cadastros</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {itens.map((i) => (
          <Link key={i.to} to={i.to} className="rounded-2xl bg-white p-5 shadow-sm hover:shadow">
            <p className="font-semibold text-gray-800">{i.titulo}</p>
            <p className="mt-1 text-sm text-gray-500">{i.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
