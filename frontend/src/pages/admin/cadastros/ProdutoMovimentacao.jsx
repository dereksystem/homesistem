import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRightLeft, Filter, Minus, Printer, Send, Settings2, AlertTriangle } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, ErrorMsg, Input, Select } from "../../../components/ui.jsx";

const fmtDataHora = (s) => (s ? new Date(s.replace(" ", "T")).toLocaleString("pt-BR") : "—");

// Rótulo, ícone e cor de cada tipo de movimento.
const TIPOS = {
  ENTRADA:       { rotulo: "Entrada",         Icone: ArrowDownToLine, cor: "var(--ok)" },
  SAIDA:         { rotulo: "Envio",           Icone: Send,            cor: "var(--accent)" },
  TRANSFERENCIA: { rotulo: "Transferência",   Icone: ArrowRightLeft,  cor: "#6366f1" },
  BAIXA:         { rotulo: "Baixa (adm.)",    Icone: Minus,           cor: "var(--warn)" },
  PERDA:         { rotulo: "Perda",           Icone: AlertTriangle,   cor: "var(--danger)" },
  AJUSTE:        { rotulo: "Ajuste",          Icone: Settings2,       cor: "var(--dim)" },
};
const meta = (t) => TIPOS[t] || { rotulo: t, Icone: Settings2, cor: "var(--dim)" };

export default function ProdutoMovimentacao({ proId, produtoNome }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [filtros, setFiltros] = useState({ inicio: "", fim: "", tipo: "" });

  async function carregar(f = filtros) {
    setErro("");
    const params = {};
    if (f.inicio) params.inicio = f.inicio;
    if (f.fim) params.fim = f.fim;
    if (f.tipo) params.tipo = f.tipo;
    try {
      const { data } = await api.get(`/produtos/${proId}/movimentacoes`, { params });
      setDados(data);
    } catch {
      setErro("Falha ao carregar as movimentações.");
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proId]);

  const set = (k) => (e) => setFiltros((f) => ({ ...f, [k]: e.target.value }));
  const limpar = () => {
    const vazio = { inicio: "", fim: "", tipo: "" };
    setFiltros(vazio);
    carregar(vazio);
  };

  function imprimir() {
    const linhas = (dados?.itens || [])
      .map((i) => `<tr><td>${fmtDataHora(i.dataHora)}</td><td>${meta(i.tipo).rotulo}</td><td style="text-align:right">${i.quantidade}</td><td>${i.loteNumero}</td><td>${i.origem || "—"}</td><td>${i.destino || "—"}</td><td>${i.requisicaoId ? "#" + i.requisicaoId : "—"}</td><td>${i.usuario || "—"}</td></tr>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Movimentação — ${produtoNome || ""}</title>
      <style>body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:24px}
      h1{font-size:16px;margin:0 0 2px}p{font-size:12px;color:#555;margin:0 0 14px}
      table{width:100%;border-collapse:collapse;font-size:11px}
      th,td{border:1px solid #ccc;padding:5px 7px;text-align:left}th{background:#f2f2f2}</style></head><body>
      <h1>Movimentação de estoque — ${produtoNome || `Produto #${proId}`}</h1>
      <p>Emitido em ${new Date().toLocaleString("pt-BR")} · ${dados?.total || 0} movimento(s)</p>
      <table><thead><tr><th>Data/hora</th><th>Tipo</th><th style="text-align:right">Qtd.</th><th>Lote</th><th>Origem</th><th>Destino</th><th>Requisição</th><th>Usuário</th></tr></thead>
      <tbody>${linhas || '<tr><td colspan="8">Nenhuma movimentação no período.</td></tr>'}</tbody></table></body></html>`;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  if (erro) return <ErrorMsg>{erro}</ErrorMsg>;
  if (!dados) return <p className="text-[12.5px] text-dim">Carregando…</p>;

  const itens = dados.itens || [];
  const porTipo = dados.porTipo || {};

  return (
    <div className="space-y-3.5">
      {/* Filtros */}
      <Card className="p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">
          <Filter size={13} /> Filtros
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[150px_150px_1fr_auto] sm:items-end">
          <div><Lbl>De</Lbl><Input type="date" value={filtros.inicio} onChange={set("inicio")} /></div>
          <div><Lbl>Até</Lbl><Input type="date" value={filtros.fim} onChange={set("fim")} /></div>
          <div>
            <Lbl>Tipo</Lbl>
            <Select value={filtros.tipo} onChange={set("tipo")}>
              <option value="">Todos</option>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
            </Select>
          </div>
          <div className="flex gap-2">
            <Btn onClick={() => carregar()}>Aplicar</Btn>
            <Btn variant="ghost" onClick={limpar}>Limpar</Btn>
          </div>
        </div>
      </Card>

      {/* Resumo por tipo + impressão */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] text-dim"><b className="text-text">{dados.total}</b> movimento(s)</span>
          {Object.entries(porTipo).map(([t, n]) => {
            const m = meta(t);
            return (
              <Badge key={t} cor={m.cor} bg={`color-mix(in srgb, ${m.cor} 14%, transparent)`}>
                {m.rotulo}: {n}
              </Badge>
            );
          })}
        </div>
        <Btn variant="ghost" onClick={imprimir} disabled={itens.length === 0}>
          <Printer size={14} /> Imprimir
        </Btn>
      </div>

      {/* Tabela */}
      {itens.length === 0 ? (
        <Card className="p-5 text-center text-[12.5px] text-dim">Nenhuma movimentação registrada para este produto.</Card>
      ) : (
        <>
        {/* Mobile: cartões empilhados */}
        <div className="space-y-2 sm:hidden">
          {itens.map((m) => {
            const t = meta(m.tipo);
            return (
              <div key={m.movId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold" style={{ color: t.cor }}><t.Icone size={14} /> {t.rotulo}</span>
                  <span className="num font-bold text-text">{m.quantidade}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-dim">
                  <span className="mono">{fmtDataHora(m.dataHora)}</span>
                  <span>{m.origem || "—"} <span className="text-faint">→</span> {m.destino || "—"}</span>
                  <span>lote <span className="mono">{m.loteNumero}</span></span>
                  {m.requisicaoId && <span>req <span className="mono">#{m.requisicaoId}</span></span>}
                  <span>{m.usuario || "—"}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop: tabela */}
        <Card className="hidden sm:block">
          <div className="overflow-x-auto">
          <div className="min-w-[820px]">
          <div className="grid grid-cols-[150px_120px_80px_1fr_1fr_90px_110px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
            <span>Data/hora</span><span>Tipo</span><span className="text-right">Qtd.</span><span>Origem → Destino</span><span>Usuário</span><span className="text-right">Req.</span><span>Lote</span>
          </div>
          {itens.map((m) => {
            const t = meta(m.tipo);
            return (
              <div key={m.movId} className="grid grid-cols-[150px_120px_80px_1fr_1fr_90px_110px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0">
                <span className="mono text-dim">{fmtDataHora(m.dataHora)}</span>
                <span className="flex items-center gap-1.5 font-semibold" style={{ color: t.cor }}>
                  <t.Icone size={13} /> {t.rotulo}
                </span>
                <span className="num text-right font-bold text-text">{m.quantidade}</span>
                <span className="truncate text-dim">{m.origem || "—"} <span className="text-faint">→</span> {m.destino || "—"}</span>
                <span className="truncate text-dim">{m.usuario || "—"}</span>
                <span className="mono text-right text-dim">{m.requisicaoId ? `#${m.requisicaoId}` : "—"}</span>
                <span className="mono truncate text-dim">{m.loteNumero}</span>
              </div>
            );
          })}
          </div>
          </div>
        </Card>
        </>
      )}
    </div>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
