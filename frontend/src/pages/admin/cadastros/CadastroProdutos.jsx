import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, PackageSearch, Plus, Snowflake } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, ErrorMsg, PageHeader, SearchInput, Select, SkeletonList } from "../../../components/ui.jsx";
import ProdutoForm from "./ProdutoForm.jsx";
import { useDefinirParams, useParamEstado, useParamNumero } from "../../../hooks/useParamEstado.js";

const POR_PAGINA = [10, 20, 50, 100];

export default function CadastroProdutos() {
  const [view, setView] = useState({ mode: "lista" });
  const [dados, setDados] = useState({ total: 0, pagina: 1, por_pagina: 20, itens: [] });
  const [carregando, setCarregando] = useState(true);
  const [grupos, setGrupos] = useState([]);
  const [subgrupos, setSubgrupos] = useState([]);
  const [formas, setFormas] = useState([]);

  // Filtros, busca e paginação vivem na URL: a tela sobrevive ao refresh,
  // volta certo no botão Voltar e o link pode ser mandado para um colega.
  const [busca] = useParamEstado("busca");
  const [grupoId] = useParamEstado("grupo");
  const [subgrupoId] = useParamEstado("subgrupo");
  const [ativo] = useParamEstado("ativo");       // "" | "true" | "false"
  const [estoque] = useParamEstado("estoque");   // "" | "com" | "sem"
  const [pagina, setPagina] = useParamNumero("pagina", 1);
  const [porPagina] = useParamNumero("porPagina", 20);
  const definirParams = useDefinirParams();
  const [erro, setErro] = useState("");

  const grupoPorId = useMemo(() => Object.fromEntries(grupos.map((g) => [g.gruId, g.gruNome])), [grupos]);
  const subgrupoPorId = useMemo(() => Object.fromEntries(subgrupos.map((s) => [s.sgrId, s.sgrNome])), [subgrupos]);
  const formaPorId = useMemo(() => Object.fromEntries(formas.map((f) => [f.ffaId, f.ffaNome])), [formas]);
  const subgruposDoGrupo = useMemo(
    () => subgrupos.filter((s) => !grupoId || s.sgrGrupoId === Number(grupoId)),
    [subgrupos, grupoId]
  );

  useEffect(() => {
    Promise.all([api.get("/apoio/grupos"), api.get("/apoio/subgrupos"), api.get("/apoio/formas-farmaceuticas")])
      .then(([g, s, f]) => { setGrupos(g.data); setSubgrupos(s.data); setFormas(f.data); })
      .catch(() => {});
  }, []);

  async function carregar() {
    const params = { pagina, por_pagina: porPagina };
    if (busca.trim()) params.busca = busca.trim();
    if (grupoId) params.grupo_id = grupoId;
    if (subgrupoId) params.subgrupo_id = subgrupoId;
    if (ativo) params.ativo = ativo;
    if (estoque) params.estoque = estoque;
    try {
      const { data } = await api.get("/produtos/grid", { params });
      setDados(data);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    if (view.mode !== "lista") return;
    carregar().catch(() => setErro("Falha ao carregar produtos."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagina, porPagina, busca, grupoId, subgrupoId, ativo, estoque, view.mode]);

  // Trocar um filtro volta para a primeira página: o conjunto de resultados é
  // outro, e continuar na página 7 do conjunto anterior não significa nada.
  const filtro = (chave) => (v) => definirParams({ [chave]: v, pagina: "" });

  if (view.mode === "form") {
    return (
      <ProdutoForm
        proId={view.proId}
        onVoltar={() => { setView({ mode: "lista" }); }}
      />
    );
  }

  const totalPag = Math.max(1, Math.ceil(dados.total / dados.por_pagina));
  const ini = dados.total === 0 ? 0 : (dados.pagina - 1) * dados.por_pagina + 1;
  const fim = Math.min(dados.pagina * dados.por_pagina, dados.total);

  return (
    <div>
      <PageHeader title="Produtos" subtitle={`${dados.total} produtos cadastrados`}>
        <Btn onClick={() => setView({ mode: "form", proId: null })}>
          <Plus size={14} strokeWidth={2.2} /> Novo produto
        </Btn>
      </PageHeader>

      <ErrorMsg>{erro}</ErrorMsg>

      {/* Filtros: busca em destaque + 4 filtros num grid compacto */}
      <div className="mb-3 space-y-2">
        <SearchInput value={busca} onChange={(e) => filtro("busca")(e.target.value)}
                     placeholder="Buscar por nome ou código…" />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Select value={grupoId} onChange={(e) => definirParams({ grupo: e.target.value, subgrupo: "", pagina: "" })}>
            <option value="">Todos os grupos</option>
            {grupos.map((g) => <option key={g.gruId} value={g.gruId}>{g.gruNome}</option>)}
          </Select>
          <Select value={subgrupoId} onChange={(e) => filtro("subgrupo")(e.target.value)} disabled={!grupoId}>
            <option value="">{grupoId ? "Todos os sub grupos" : "Sub grupo"}</option>
            {subgruposDoGrupo.map((s) => <option key={s.sgrId} value={s.sgrId}>{s.sgrNome}</option>)}
          </Select>
          <Select value={estoque} onChange={(e) => filtro("estoque")(e.target.value)}>
            <option value="">Estoque (todos)</option>
            <option value="com">Com estoque</option>
            <option value="sem">Sem estoque</option>
          </Select>
          <Select value={ativo} onChange={(e) => filtro("ativo")(e.target.value)}>
            <option value="">Ativos e inativos</option>
            <option value="true">Só ativos</option>
            <option value="false">Só inativos</option>
          </Select>
        </div>
      </div>

      {carregando ? (
        <SkeletonList rows={8} />
      ) : dados.itens.length === 0 ? (
        <EmptyState Icone={PackageSearch} titulo="Nenhum produto encontrado"
                    descricao="Ajuste a busca e os filtros, ou cadastre um novo produto.">
          <Btn onClick={() => setView({ mode: "form", proId: null })}>
            <Plus size={14} strokeWidth={2.2} /> Novo produto
          </Btn>
        </EmptyState>
      ) : (
      <>
      {/* Mobile: cartões empilhados */}
      <div className="space-y-2 sm:hidden">
        {dados.itens.map((p) => (
          <button key={p.proId} onClick={() => setView({ mode: "form", proId: p.proId })}
                  className="flex w-full items-start gap-2.5 rounded-[12px] border border-border bg-panel p-3 text-left shadow-token">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-semibold text-text">{p.proNome}</span>
                {p.proRefrigerado && <Snowflake size={12} className="flex-none text-[#0ea5e9]" />}
              </div>
              <div className="truncate text-[11px] text-faint">
                {[formaPorId[p.proFormaId], p.proConcentracao].filter(Boolean).join(" · ") || (p.proEan || p.proTipo)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-dim">
                <span>{grupoPorId[p.proGrupoId] || "Sem grupo"}</span>
                {subgrupoPorId[p.proSubgrupoId] && <><span className="text-border">·</span><span>{subgrupoPorId[p.proSubgrupoId]}</span></>}
                <span className="text-border">·</span>
                <span>estoque <b className="num text-text">{p.estoqueTotal}</b></span>
              </div>
            </div>
            {p.proAtivo
              ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
              : <Badge cor="var(--dim)" bg="var(--panel3)">INATIVO</Badge>}
          </button>
        ))}
      </div>

      {/* Desktop: tabela */}
      <Card className="hidden sm:block">
        <div className="overflow-x-auto">
        <div className="min-w-[700px]">
        <div className="grid grid-cols-[1fr_130px_130px_90px_90px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Produto</span><span>Grupo</span><span>Sub grupo</span><span className="text-right">Estoque</span><span className="text-right">Status</span>
        </div>
        {(
          dados.itens.map((p) => (
            <button key={p.proId} onClick={() => setView({ mode: "form", proId: p.proId })}
                    className="grid w-full grid-cols-[1fr_130px_130px_90px_90px] items-center border-b border-hair px-4 py-[10px] text-left text-[12.5px] last:border-b-0 hover:bg-panel2">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-text">
                  {p.proNome}
                  {p.proRefrigerado && <Snowflake size={12} className="ml-1 inline align-text-top text-[#0ea5e9]" />}
                </span>
                <span className="block truncate text-[11px] text-faint">
                  {[formaPorId[p.proFormaId], p.proConcentracao].filter(Boolean).join(" · ") || (p.proEan ? p.proEan : p.proTipo)}
                </span>
              </span>
              <span className="truncate text-dim">{grupoPorId[p.proGrupoId] || "—"}</span>
              <span className="truncate text-dim">{subgrupoPorId[p.proSubgrupoId] || "—"}</span>
              <span className="num text-right font-semibold" style={{ color: p.estoqueTotal > 0 ? "var(--text)" : "var(--faint)" }}>{p.estoqueTotal}</span>
              <span className="text-right">
                {p.proAtivo
                  ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
                  : <Badge cor="var(--dim)" bg="var(--panel3)">INATIVO</Badge>}
              </span>
            </button>
          ))
        )}
        </div>
        </div>
      </Card>
      </>
      )}

      {/* Paginação */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-dim">
        <div className="flex items-center gap-2">
          <span>Por página:</span>
          <Select className="w-auto" value={porPagina} onChange={(e) => definirParams({ porPagina: e.target.value, pagina: "" })}>
            {POR_PAGINA.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <span>{ini}–{fim} de {dados.total}</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPagina(Math.max(1, pagina - 1))} disabled={dados.pagina <= 1}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-border text-dim transition hover:bg-panel3 disabled:opacity-40">
              <ChevronLeft size={16} />
            </button>
            <span className="px-1 text-[12px] font-semibold text-text">{dados.pagina}/{totalPag}</span>
            <button onClick={() => setPagina(Math.min(totalPag, pagina + 1))} disabled={dados.pagina >= totalPag}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-border text-dim transition hover:bg-panel3 disabled:opacity-40">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
