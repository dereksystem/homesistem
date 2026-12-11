import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Card, EmptyState, PageHeader, Select, SkeletonList } from "../../components/ui.jsx";
import { useParamEstado } from "../../hooks/useParamEstado.js";

const STATUS_ROTULO = {
  PEDIDO: "Aguardando", SEPARADO: "Em separação", ENVIADO: "Em trânsito", ENTREGUE: "Entregue",
  CONFIRMADO: "Confirmado", CONFIRMADO_COM_FALTA: "Com falta", RECUSADO: "Recusado",
};

const ABAS = [
  { id: "requisicoes", rotulo: "Requisições" },
  { id: "entregas", rotulo: "Entregas" },
  { id: "movimentacoes", rotulo: "Movimentações" },
];

export default function Relatorios() {
  // A aba fica na URL: dá para mandar o link já aberto na aba certa.
  const [aba, setAba] = useParamEstado("rel", "requisicoes");

  return (
    <div>
      <PageHeader title="Relatórios" subtitle="Indicadores de operação e rastreabilidade" />
      <div className="mb-4 flex items-center gap-0.5 border-b border-border">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)}
                  className={`-mb-px px-3.5 py-2 text-[12.5px] font-semibold transition ${
                    aba === a.id ? "border-b-2 border-accent text-accent" : "text-dim hover:text-text"
                  }`}>
            {a.rotulo}
          </button>
        ))}
      </div>
      {aba === "requisicoes" && <RelRequisicoes />}
      {aba === "entregas" && <RelEntregas />}
      {aba === "movimentacoes" && <RelMovimentacoes />}
    </div>
  );
}

function RelRequisicoes() {
  const [dados, setDados] = useState(null);
  useEffect(() => { api.get("/relatorios/requisicoes").then((r) => setDados(r.data)); }, []);
  if (!dados) return <Carregando />;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <KpiCard titulo="Total de requisições" valor={dados.total} />
      {Object.entries(dados.porStatus).map(([s, n]) => (
        <KpiCard key={s} titulo={STATUS_ROTULO[s] || s} valor={n} />
      ))}
    </div>
  );
}

function RelEntregas() {
  const [linhas, setLinhas] = useState(null);
  useEffect(() => { api.get("/relatorios/entregas").then((r) => setLinhas(r.data)); }, []);
  if (!linhas) return <Carregando />;
  if (linhas.length === 0) return <Vazio />;
  return (
    <>
      <div className="space-y-2 sm:hidden">
        {linhas.map((e) => (
          <div key={e.reqId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-text">{e.paciente}</span>
              <span className="mono text-dim">#{e.reqId}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-dim">
              <span style={{ color: e.status === "CONFIRMADO_COM_FALTA" ? "var(--warn)" : "var(--ok)" }}>{STATUS_ROTULO[e.status]}</span>
              <span>{e.itens} itens</span>
              {e.itensComFalta > 0 && <span className="text-warn">{e.itensComFalta} c/ falta</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden sm:block">
        <Tabela cols="60px 1fr 130px 70px 90px" cabecalho={["#", "Paciente", "Status", "Itens", "Com falta"]}>
          {linhas.map((e) => (
            <Linha key={e.reqId} cols="60px 1fr 130px 70px 90px">
              <span className="mono text-dim">#{e.reqId}</span>
              <span className="font-semibold text-text">{e.paciente}</span>
              <span style={{ color: e.status === "CONFIRMADO_COM_FALTA" ? "var(--warn)" : "var(--ok)" }}>
                {STATUS_ROTULO[e.status]}
              </span>
              <span className="num">{e.itens}</span>
              <span className="num">{e.itensComFalta > 0 ? e.itensComFalta : "—"}</span>
            </Linha>
          ))}
        </Tabela>
      </div>
    </>
  );
}

function RelMovimentacoes() {
  const [linhas, setLinhas] = useState(null);
  const [tipo, setTipo] = useState("");
  useEffect(() => {
    api.get("/relatorios/movimentacoes", { params: tipo ? { tipo } : {} }).then((r) => setLinhas(r.data));
  }, [tipo]);
  return (
    <div className="space-y-3">
      <Select className="w-auto" value={tipo} onChange={(e) => setTipo(e.target.value)}>
        <option value="">Todos os tipos</option>
        {["ENTRADA", "SAIDA", "TRANSFERENCIA", "BAIXA", "AJUSTE"].map((t) => <option key={t}>{t}</option>)}
      </Select>
      {!linhas ? <Carregando /> : linhas.length === 0 ? <Vazio /> : (
        <>
          <div className="space-y-2 sm:hidden">
            {linhas.map((m) => (
              <div key={m.movId} className="rounded-[12px] border border-border bg-panel p-3 shadow-token">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text">{m.tipo}</span>
                  <span className="num font-bold text-text">{m.quantidade}</span>
                </div>
                <div className="mt-0.5 text-[12px] text-text">{m.produtoNome} <span className="mono text-dim">· {m.loteNumero}</span></div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-dim">
                  <span>{(m.origem || "—") + " → " + (m.destino || "—")}</span>
                  <span>{m.usuario}</span>
                  <span className="mono text-faint">{new Date(m.dataHora).toLocaleString("pt-BR")}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden sm:block">
            <Tabela cols="110px 1fr 100px 60px 1fr 120px 150px"
                    cabecalho={["Tipo", "Produto", "Lote", "Qtd", "Origem → Destino", "Usuário", "Data"]}>
              {linhas.map((m) => (
                <Linha key={m.movId} cols="110px 1fr 100px 60px 1fr 120px 150px">
                  <span className="font-semibold text-text">{m.tipo}</span>
                  <span className="text-text">{m.produtoNome}</span>
                  <span className="mono text-dim">{m.loteNumero}</span>
                  <span className="num">{m.quantidade}</span>
                  <span className="text-dim">{(m.origem || "—") + " → " + (m.destino || "—")}</span>
                  <span className="text-dim">{m.usuario}</span>
                  <span className="mono text-faint">{new Date(m.dataHora).toLocaleString("pt-BR")}</span>
                </Linha>
              ))}
            </Tabela>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ titulo, valor }) {
  return (
    <Card className="p-4">
      <p className="text-[12px] text-dim">{titulo}</p>
      <p className="num mt-1 text-[28px] font-extrabold text-text">{valor}</p>
    </Card>
  );
}

function Tabela({ cols, cabecalho, children }) {
  return (
    <Card className="overflow-x-auto">
      <div className="grid border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint"
           style={{ gridTemplateColumns: cols, minWidth: 640 }}>
        {cabecalho.map((c) => <span key={c}>{c}</span>)}
      </div>
      <div style={{ minWidth: 640 }}>{children}</div>
    </Card>
  );
}

function Linha({ cols, children }) {
  return (
    <div className="grid items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0 hover:bg-panel2"
         style={{ gridTemplateColumns: cols }}>
      {children}
    </div>
  );
}

function Carregando() { return <SkeletonList rows={5} />; }
function Vazio() { return <EmptyState titulo="Sem dados" descricao="Não há registros para este relatório no momento." />; }
