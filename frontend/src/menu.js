import {
  BarChart3, Factory, FileUp, FlaskConical, Folder, KanbanSquare, LayoutDashboard,
  PackagePlus, Pill, RefreshCw, Ruler, ScrollText, Settings, ShieldCheck, ShoppingCart,
  Tag, Tags, Truck, UserCog, Users, Warehouse,
} from "lucide-react";

// Áreas de navegação do painel administrativo. Fonte única usada pela sidebar,
// pela barra do topo, pelo breadcrumb e pela busca (Ctrl+K).
// `modulo` controla a visibilidade pelo Grupo de Acesso (null = sempre visível).
// Um nó com `itens` é uma seção/menu (pode aninhar); sem `itens` é um link direto.
export const AREAS = [
  { id: "inicio", rotulo: "Início", modulo: null, to: "/", fim: true, Icone: LayoutDashboard },
  { id: "painel", rotulo: "Painel", modulo: "painel", to: "/painel", Icone: KanbanSquare },
  {
    id: "cadastros", rotulo: "Cadastros", modulo: "cadastro", Icone: Folder,
    itens: [
      { to: "/cadastros/pacientes", rotulo: "Pacientes", Icone: Users },
      { to: "/cadastros/usuarios", rotulo: "Usuários", Icone: UserCog },
      { to: "/cadastros/fornecedores", rotulo: "Fornecedores", Icone: Truck },
      {
        id: "cad-estoque", rotulo: "Estoque", Icone: Warehouse,
        itens: [
          { to: "/cadastros/produtos", rotulo: "Produtos", Icone: Pill },
          { to: "/cadastros/unidades", rotulo: "Unidade", Icone: Ruler },
          { to: "/cadastros/formas", rotulo: "Forma farmacêutica", Icone: FlaskConical },
          { to: "/cadastros/fabricantes", rotulo: "Lab/Fabricante", Icone: Factory },
          { to: "/cadastros/grupos", rotulo: "Grupo", Icone: Tags },
          { to: "/cadastros/subgrupos", rotulo: "Sub grupo", Icone: Tag },
        ],
      },
    ],
  },
  {
    id: "operacao", rotulo: "Estoque · Operação", modulo: "estoque", Icone: PackagePlus,
    itens: [
      { to: "/importar-xml", rotulo: "Entrada com XML", Icone: FileUp },
      { to: "/entrada-manual", rotulo: "Entrada manual", Icone: PackagePlus },
      { to: "/estoque", rotulo: "Saldo e validade", Icone: Warehouse },
    ],
  },
  { id: "movimentacao", rotulo: "Compras", modulo: "movimentacao", to: "/compras", Icone: ShoppingCart },
  { id: "relatorios", rotulo: "Relatórios", modulo: "relatorios", to: "/relatorios", Icone: BarChart3 },
  {
    id: "config", rotulo: "Configurações", modulo: "configuracoes", Icone: Settings,
    itens: [
      { to: "/config/painel", rotulo: "Painel", Icone: RefreshCw },
      { to: "/config/grupos", rotulo: "Grupos de acesso", Icone: ShieldCheck },
      { to: "/config/log", rotulo: "Log de atividades", Icone: ScrollText },
    ],
  },
];

/** Filtra as áreas visíveis para os módulos do Grupo de Acesso do usuário. */
export function areasVisiveis(modulos) {
  return AREAS.filter((a) => !a.modulo || !modulos || modulos.includes(a.modulo));
}

/** Primeira folha (nó com `to`) de uma área/seção — destino padrão ao clicar no grupo. */
export function primeiraFolha(node) {
  let n = node;
  while (n.itens) n = n.itens[0];
  return n;
}

/** Lista plana de destinos navegáveis (para busca Ctrl+K e breadcrumb). */
export function leafItems(modulos) {
  const out = [];
  for (const area of areasVisiveis(modulos)) {
    const areaTo = primeiraFolha(area).to;
    const walk = (node) => {
      if (node.itens) node.itens.forEach(walk);
      else out.push({ ...node, areaId: area.id, areaRotulo: area.rotulo, areaTo });
    };
    walk(area);
  }
  return out;
}

/** Acha o destino (e sua área) que corresponde ao pathname atual. */
export function leafByPath(pathname, modulos) {
  const itens = leafItems(modulos);
  return itens.find((i) => (i.fim ? pathname === i.to : pathname === i.to || pathname.startsWith(i.to + "/")));
}
