import { Link } from "react-router-dom";
import { Boxes, Pill, Tags, Truck, UserCog, Users } from "lucide-react";
import { PageHeader } from "../../../components/ui.jsx";

const itens = [
  { to: "/cadastros/pacientes", titulo: "Pacientes", desc: "Cadastro e vínculo de enfermeiros", Icone: Users },
  { to: "/cadastros/produtos", titulo: "Produtos", desc: "Medicamentos e materiais", Icone: Pill },
  { to: "/cadastros/apoio", titulo: "Unidades, marcas e grupos", desc: "Tabelas de apoio do produto", Icone: Tags },
  { to: "/cadastros/lotes", titulo: "Lotes", desc: "Controle de lote e validade", Icone: Boxes },
  { to: "/cadastros/fornecedores", titulo: "Fornecedores", desc: "Cadastro de fornecedores", Icone: Truck },
  { to: "/cadastros/usuarios", titulo: "Usuários", desc: "Acesso e perfis (RBAC)", Icone: UserCog },
];

export default function CadastrosHome() {
  return (
    <div>
      <PageHeader title="Cadastros" subtitle="Tabelas base do sistema" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {itens.map(({ to, titulo, desc, Icone }) => (
          <Link key={to} to={to}
                className="flex items-start gap-3 rounded-[11px] border border-border bg-panel p-4 shadow-token transition hover:border-accent">
            <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-lg"
                  style={{ color: "var(--accent)", background: "color-mix(in srgb, var(--accent) 14%, transparent)" }}>
              <Icone size={18} strokeWidth={1.8} />
            </span>
            <div>
              <p className="text-[13.5px] font-bold text-text">{titulo}</p>
              <p className="mt-0.5 text-[12px] text-dim">{desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
