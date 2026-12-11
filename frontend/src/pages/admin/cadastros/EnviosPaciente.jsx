import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Send } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Card, EmptyState, Input, SkeletonList, statusReq } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmtData = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

// Início padrão = 1º dia do mês atual; fim = hoje.
const inicioPadrao = () => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)); };

export default function EnviosPaciente({ pacId }) {
  const [requisicoes, setRequisicoes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [inicio, setInicio] = useState(inicioPadrao());
  const [fim, setFim] = useState(ymd(new Date()));
  const [expandida, setExpandida] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  useEffect(() => {
    Promise.all([
      api.get("/requisicoes", { params: { paciente_id: pacId } }),
      api.get("/produtos").catch(() => ({ data: [] })),
    ])
      .then(([r, p]) => { setRequisicoes(r.data); setProdutos(p.data); })
      .catch(() => toast.error("Falha ao carregar as solicitações."))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacId]);

  // Filtra pelo período (data da solicitação) e ordena do mais recente.
  const filtradas = useMemo(() => {
    return requisicoes
      .filter((r) => {
        const d = (r.reqDataSolicitacao || "").slice(0, 10);
        if (!d) return true;
        if (inicio && d < inicio) return false;
        if (fim && d > fim) return false;
        return true;
      })
      .sort((a, b) => b.reqId - a.reqId);
  }, [requisicoes, inicio, fim]);

  return (
    <div className="space-y-3.5">
      <Card className="p-4">
        <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Período</div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Lbl>Data inicial</Lbl>
            <Input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className="w-44" />
          </div>
          <div>
            <Lbl>Data final</Lbl>
            <Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="w-44" />
          </div>
          <span className="pb-2 text-[12px] text-dim">{filtradas.length} solicitação(ões) no período</span>
        </div>
      </Card>

      {carregando ? (
        <SkeletonList rows={4} />
      ) : filtradas.length === 0 ? (
        <EmptyState Icone={Send} titulo="Nenhuma solicitação no período"
                    descricao="Ajuste o período acima, ou crie uma solicitação pela aba Prescrição/Kit." />
      ) : (
        <div className="space-y-2">
          {filtradas.map((r) => {
            const s = statusReq(r.reqStatus, r.reqNivelUrgencia);
            const aberto = expandida === r.reqId;
            return (
              <Card key={r.reqId}>
                <button onClick={() => setExpandida(aberto ? null : r.reqId)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="mono text-[13px] font-bold text-text">#{r.reqId}</span>
                  <div className="flex-1">
                    <div className="text-[12.5px] text-text">
                      {r.itens.length} {r.itens.length === 1 ? "item" : "itens"}
                      <span className="text-dim"> · {r.reqNivelUrgencia}</span>
                    </div>
                    <div className="text-[11.5px] text-faint">solicitado em {fmtData(r.reqDataSolicitacao)}</div>
                  </div>
                  <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
                  <ChevronDown size={16} className="text-faint" style={{ transform: aberto ? "rotate(180deg)" : "none" }} />
                </button>

                {aberto && (
                  <div className="border-t border-hair px-4 py-3">
                    <div className="grid grid-cols-[1fr_70px_70px_70px] border-b border-hair pb-1.5 text-[10px] font-bold uppercase tracking-[0.04em] text-faint">
                      <span>Produto</span><span className="text-right">Solic.</span><span className="text-right">Env.</span><span className="text-right">Receb.</span>
                    </div>
                    {r.itens.map((it) => (
                      <div key={it.rqiId} className="grid grid-cols-[1fr_70px_70px_70px] items-center py-1.5 text-[12.5px]">
                        <span className="text-text">{prodPorId[it.rqiProdutoId] || `Produto ${it.rqiProdutoId}`}</span>
                        <span className="num text-right text-dim">{it.rqiQtdeSolicitada}</span>
                        <span className="num text-right text-dim">{it.rqiQtdeEnviada}</span>
                        <span className="num text-right" style={{ color: it.rqiFalta > 0 ? "var(--warn)" : "var(--text)" }}>
                          {it.rqiQtdeRecebida}{it.rqiFalta > 0 ? ` (−${it.rqiFalta})` : ""}
                        </span>
                      </div>
                    ))}
                    <div className="mt-2 flex flex-wrap gap-x-4 text-[11px] text-faint">
                      {r.reqDataEnvio && <span>Enviado: {fmtData(r.reqDataEnvio)}</span>}
                      {r.reqDataEntrega && <span>Entregue: {fmtData(r.reqDataEntrega)}</span>}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

const Lbl = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);
