// Descrições de cada tela, exibidas pelo botão de informação (ⓘ) no topo.
// FONTE ÚNICA: mantenha este arquivo atualizado sempre que uma tela mudar de
// função. `resumo` = o que a tela faz (1 frase); `topicos` = ações principais.
// Há dois espaços (admin/enfermeiro) porque a rota "/" significa telas diferentes.

const ADMIN = {
  "/": {
    titulo: "Início (Dashboard)",
    resumo: "Visão geral da operação em um relance.",
    topicos: [
      "Cartões com totais (na farmácia, nas casas, em trânsito, alertas) — clicáveis.",
      "Requisições recentes e alertas da Coordenação em tempo real.",
    ],
  },
  "/painel": {
    titulo: "Painel — Monitor de Requisições",
    resumo: "Acompanha as requisições por etapa, com as emergências em destaque.",
    topicos: [
      "Colunas: Abertas → Em separação → Em trânsito → Entregues.",
      "“Separar” coleta por validade (FEFO); “Liberar envio” despacha.",
      "Atualiza sozinho conforme Configurações → Painel.",
    ],
  },
  "/importar-xml": {
    titulo: "Entrada com XML (NF-e)",
    resumo: "Dá entrada no estoque importando o XML da nota fiscal.",
    topicos: [
      "Arraste o arquivo .xml da NF-e.",
      "Cadastra fornecedor, produtos e lotes automaticamente e lança a entrada na Central.",
    ],
  },
  "/entrada-manual": {
    titulo: "Entrada manual",
    resumo: "Lança entrada de estoque na farmácia central sem XML.",
    topicos: ["Escolha o lote e a quantidade.", "Use quando não houver nota fiscal eletrônica."],
  },
  "/compras": {
    titulo: "Pedidos de compra",
    resumo: "Controla os pedidos de compra ao fornecedor.",
    topicos: ["Criar, receber ou cancelar pedidos.", "A entrada física no estoque é via NF-e ou entrada manual."],
  },
  "/estoque": {
    titulo: "Saldo e validade",
    resumo: "Consulta o saldo de estoque e os vencimentos.",
    topicos: ["Saldo por local (Central e Casas).", "Alertas de validade próxima (motor FEFO)."],
  },
  "/relatorios": {
    titulo: "Relatórios",
    resumo: "Relatórios gerenciais da operação.",
    topicos: ["Requisições por status.", "Entregas (com e sem falta).", "Movimentações (livro-razão)."],
  },
  "/cadastros": {
    titulo: "Cadastros",
    resumo: "Atalhos para os cadastros do sistema.",
  },
  "/cadastros/pacientes": {
    titulo: "Cadastro de pacientes",
    resumo: "Cadastra e gerencia os pacientes e tudo ligado a eles.",
    topicos: [
      "Abas: Principal, Enfermeiro (escala), Prescrição, Kit, Envios, Perdas.",
      "A Casa (almoxarifado satélite) é criada automaticamente.",
      "O Kit gera requisições agendadas a cada período.",
    ],
  },
  "/cadastros/produtos": {
    titulo: "Cadastro de produtos",
    resumo: "Catálogo de medicamentos e materiais.",
    topicos: [
      "Grid com busca e filtros; abas Principal, Estoque, Perdas e Movimentação por produto.",
      "Sub-abas dos catálogos de apoio (Unidade, Forma, Fabricante, Grupo, Sub grupo).",
    ],
  },
  "/cadastros/fornecedores": {
    titulo: "Cadastro de fornecedores",
    resumo: "Mantém os fornecedores usados nas compras e notas fiscais.",
  },
  "/cadastros/usuarios": {
    titulo: "Cadastro de usuários",
    resumo: "Gerencia os usuários e seus perfis de acesso.",
    topicos: ["Perfis: Administrador, Farmacêutico, Enfermeiro.", "O login é pelo ID do usuário."],
  },
  "/cadastros/unidades": { titulo: "Unidades", resumo: "Unidades de medida (sigla + descrição) usadas nos produtos." },
  "/cadastros/formas": { titulo: "Formas farmacêuticas", resumo: "Como o medicamento se apresenta (comprimido, ampola...)." },
  "/cadastros/fabricantes": { titulo: "Laboratórios / Fabricantes", resumo: "Quem produz o medicamento." },
  "/cadastros/grupos": { titulo: "Grupos", resumo: "Categorias de produto." },
  "/cadastros/subgrupos": { titulo: "Sub grupos", resumo: "Subcategorias dentro de um grupo." },
  "/config/painel": {
    titulo: "Configurações — Painel",
    resumo: "Define de quanto em quanto tempo o Painel se atualiza sozinho.",
  },
  "/config/grupos": {
    titulo: "Grupos de acesso",
    resumo: "Define quais módulos do painel cada grupo de usuários enxerga.",
  },
  "/config/log": {
    titulo: "Log de atividades",
    resumo: "Auditoria de todas as ações de escrita (quem, o quê e quando).",
  },
};

const ENFERMEIRO = {
  "/": {
    titulo: "Início do paciente",
    resumo: "Resumo do paciente que você está atendendo.",
    topicos: [
      "Dados do paciente, pedidos em aberto e alertas de estoque baixo.",
      "Aviso de medicamento vencido na casa, com atalho para a retirada.",
    ],
  },
  "/administracao": {
    titulo: "Administrar medicamento",
    resumo: "Registra a administração de um medicamento e dá baixa no estoque da casa.",
    topicos: ["Bipe o código de barras (scanner) para confirmar o item."],
  },
  "/perdas": {
    titulo: "Registrar perda",
    resumo: "Registra a perda de uma dosagem, com baixa no estoque da casa.",
  },
  "/vencidos": {
    titulo: "Retirar vencidos",
    resumo: "Lista os medicamentos vencidos que ainda constam no estoque desta casa.",
    topicos: [
      "Separe fisicamente os itens antes de marcar e confirmar.",
      "Ao confirmar, o saldo sai da casa e vai para a quarentena da farmácia.",
      "Fica registrado quem retirou, quando, de qual lote e a quantidade.",
    ],
  },
  "/estoque": {
    titulo: "Estoque do paciente",
    resumo: "Mostra o que há na casa do paciente, por produto e validade.",
  },
  "/receita": {
    titulo: "Receitas",
    resumo: "Cadastra e consulta as receitas (prescrições) do paciente.",
  },
  "/pedidos/novo": {
    titulo: "Realizar pedido",
    resumo: "Cria um pedido (requisição) de itens para o paciente.",
    topicos: ["Busque por nome/código ou use o scanner.", "Defina o nível de urgência."],
  },
  "/pedidos/receber": {
    titulo: "Receber pedidos",
    resumo: "Confere e recebe, item a item, o que a farmácia enviou.",
    topicos: ["O estoque entra na casa só quando você confere.", "Total, parcial (com falta) ou recusa."],
  },
  "/pedidos/historico": {
    titulo: "Histórico de pedidos",
    resumo: "Lista os pedidos do paciente e seus status.",
  },
  "/perfil": {
    titulo: "Perfil",
    resumo: "Seus dados, tema e o certificado para liberar a câmera do scanner.",
  },
  "/alertas": {
    titulo: "Alertas",
    resumo: "Avisos relacionados ao paciente.",
  },
};

const MAPAS = { admin: ADMIN, enfermeiro: ENFERMEIRO };

/** Retorna a info da tela: tenta o caminho exato e depois o prefixo mais longo. */
export function infoForPath(area, pathname) {
  const mapa = MAPAS[area] || ADMIN;
  if (mapa[pathname]) return mapa[pathname];
  let melhor = null;
  for (const chave of Object.keys(mapa)) {
    if (chave !== "/" && pathname.startsWith(chave + "/")) {
      if (!melhor || chave.length > melhor.length) melhor = chave;
    }
  }
  return melhor ? mapa[melhor] : null;
}
