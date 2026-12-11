import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Printer, Filter } from "lucide-react";
import api from "../../../api/client.js";
import { Btn, Card, ErrorMsg, Input, Select } from "../../../components/ui.jsx";

const fmt = (s) => (s ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "—");

export default function ProdutoPerdas({ proId, produtoNome }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [filtros, setFiltros] = useState({ inicio: "", fim: "", pacienteId: "" });

  async function carregar() {
    setErro("");
    const params = {};
    if (filtros.inicio) params.inicio = filtros.inicio;
    if (filtros.fim) params.fim = filtros.fim;
    if (filtros.pacienteId) params.paciente_id = filtros.pacienteId;
    try {
      const { data } = await api.get(`/produtos/${proId}/perdas`, { params });
      setDados(data);
    } catch {
      setErro("Falha ao carregar as perdas.");
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proId]);

  // Lista de pacientes presente nos resultados (para o filtro), preservando a ordem alfabética.
  const pacientes = useMemo(() => {
    const mapa = new Map();
    (dados?.itens || []).forEach((i) => mapa.set(i.pacienteId, i.pacienteNome));
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [dados]);

  const set = (k) => (e) => setFiltros((f) => ({ ...f, [k]: e.target.value }));
  const limpar = () => {
    setFiltros({ inicio: "", fim: "", pacienteId: "" });
    setDados(null);
    api.get(`/produtos/${proId}/perdas`).then((r) => setDados(r.data)).catch(() => setErro("Falha ao carregar as perdas."));
  };

  function imprimir() {
    const linhas = (dados?.itens || [])
      .map((i) => `<tr><td>${fmt(i.data)}</td><td style="text-align:right">${i.quantidade}</td><td>${i.pacienteNome}</td><td>${i.usuario || "—"}</td><td>${i.motivo || "—"}</td></tr>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Perdas — ${produtoNome || ""}</title>
      <style>body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:24px}
      h1{font-size:16px;margin:0 0 2px}p{font-size:12px;color:#555;margin:0 0 14px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
      th{background:#f2f2f2}tfoot td{font-weight:bold}</style></head><body>
      <h1>Perdas de dosagem — ${produtoNome || `Produto #${proId}`}</h1>
      <p>Emitido em ${new Date().toLocaleString("pt-BR")} · ${dados?.total || 0} registro(s)</p>
      <table><thead><tr><th>Data</th><th style="text-align:right">Dosagem</th><th>Paciente</th><th>Enfermeiro</th><th>Motivo</th></tr></thead>
      <tbody>${linhas || '<tr><td colspan="5">Nenhuma perda no período.</td></tr>'}</tbody>
      <tfoot><tr><td>Total</td><td style="text-align:right">${dados?.totalQuantidade || 0}</td><td colspan="3"></td></tr></tfoot>
      </table></body></html>`;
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
            <Lbl>Paciente</Lbl>
            <Select value={filtros.pacienteId} onChange={set("pacienteId")}>
              <option value="">Todos</option>
              {pacientes.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </Select>
          </div>
          <div className="flex gap-2">
            <Btn onClick={carregar}>Aplicar</Btn>
            <Btn variant="ghost" onClick={limpar}>Limpar</Btn>
          </div>
        </div>
      </Card>

      {/* Resumo + impressão */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-dim">
          <b className="text-text">{dados.total}</b> perda(s) ·
          dosagem total <b className="num text-warn">{dados.totalQuantidade}</b>
        </p>
        <Btn variant="ghost" onClick={imprimir} disabled={itens.length === 0}>
          <Printer size={14} /> Imprimir
        </Btn>
      </div>

      {/* Tabela */}
      {itens.length === 0 ? (
        <Card className="p-5 text-center text-[12.5px] text-dim">Nenhuma perda registrada para este produto.</Card>
      ) : (
        <>
        {/* Mobile: cartões empilhados */}
        <div className="space-y-2 sm:hidden">
          {itens.map((p) => (
            <div key={p.perId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-text">{p.pacienteNome}</span>
                <span className="num font-bold text-warn">{p.quantidade}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-dim">
                <span className="mono">{fmt(p.data)}</span>
                <span>{p.usuario || "—"}</span>
                {p.motivo && <span className="flex items-center gap-1"><AlertTriangle size={12} className="text-warn" />{p.motivo}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: tabela */}
        <Card className="hidden sm:block">
          <div className="overflow-x-auto">
          <div className="min-w-[640px]">
          <div className="grid grid-cols-[110px_90px_1fr_1fr_1.2fr] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
            <span>Data</span><span className="text-right">Dosagem</span><span>Paciente</span><span>Enfermeiro</span><span>Motivo</span>
          </div>
          {itens.map((p) => (
            <div key={p.perId} className="grid grid-cols-[110px_90px_1fr_1fr_1.2fr] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0">
              <span className="mono text-dim">{fmt(p.data)}</span>
              <span className="num text-right font-bold text-warn">{p.quantidade}</span>
              <span className="font-semibold text-text">{p.pacienteNome}</span>
              <span className="text-dim">{p.usuario || "—"}</span>
              <span className="flex items-center gap-1.5 truncate text-dim">
                {p.motivo ? <AlertTriangle size={13} className="flex-none text-warn" /> : null}{p.motivo || "—"}
              </span>
            </div>
          ))}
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
