import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import api from "../../api/client.js";
import { useToast } from "../../components/Toast.jsx";

export default function ReceberPedido() {
  const { reqId } = useParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(null);
  const [produtos, setProdutos] = useState([]);
  const [recebido, setRecebido] = useState({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  useEffect(() => {
    Promise.all([api.get(`/requisicoes/${reqId}`), api.get("/produtos")])
      .then(([r, p]) => {
        setPedido(r.data);
        setProdutos(p.data);
        const inicial = {};
        r.data.itens.forEach((it) => { inicial[it.rqiProdutoId] = it.rqiQtdeEnviada; });
        setRecebido(inicial);
      })
      .catch(() => setErro("Não foi possível carregar o pedido."));
  }, [reqId]);

  if (erro) return <div className="m-3.5 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{erro}</div>;
  if (!pedido) return <p className="p-4 text-[12.5px] text-dim">Carregando…</p>;

  const faltantes = pedido.itens.filter((it) => Number(recebido[it.rqiProdutoId] ?? 0) < it.rqiQtdeEnviada);
  const temFalta = faltantes.length > 0;

  function ajustar(produtoId, d, max) {
    setRecebido((r) => {
      const atual = Number(r[produtoId] ?? 0);
      return { ...r, [produtoId]: Math.max(0, Math.min(atual + d, max)) };
    });
  }

  async function confirmar() {
    setSalvando(true);
    try {
      await api.post(`/requisicoes/${reqId}/receber`, {
        itens: pedido.itens.map((it) => ({
          produto_id: it.rqiProdutoId,
          quantidade_recebida: Number(recebido[it.rqiProdutoId] ?? 0),
        })),
      });
      toast.success(temFalta ? "Recebimento parcial confirmado." : "Recebimento confirmado.");
      navigate("/pedidos/historico", { replace: true });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao confirmar o recebimento.");
    } finally {
      setSalvando(false);
    }
  }

  async function recusar() {
    setSalvando(true);
    try {
      await api.post(`/requisicoes/${reqId}/recusar`, { motivo: "Recusado no recebimento" });
      toast.success("Pedido recusado.");
      navigate("/pedidos/historico", { replace: true });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao recusar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex h-full flex-col animate-[fadein_.2s_ease]">
      <div className="flex-none border-b border-hair bg-panel px-3.5 py-3">
        <div className="mono text-[13px] font-bold text-text">Pedido #{pedido.reqId}</div>
        <div className="text-[12px] text-dim">Confira a quantidade recebida de cada item.</div>
      </div>

      <div className="scr flex-1 overflow-y-auto px-3.5 py-3">
        <div className="space-y-2.5">
          {pedido.itens.map((it) => {
            const rec = Number(recebido[it.rqiProdutoId] ?? 0);
            const falta = it.rqiQtdeEnviada - rec;
            return (
              <div key={it.rqiId} className="rounded-[14px] border border-border bg-panel p-3.5 shadow-token"
                   style={falta > 0 ? { borderColor: "var(--warn)" } : undefined}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-bold text-text">{prodPorId[it.rqiProdutoId] || `Produto ${it.rqiProdutoId}`}</span>
                  <span className="num text-[11.5px] text-faint">enviado {it.rqiQtdeEnviada}</span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[12px] text-dim">Recebido</span>
                  <div className="flex items-center overflow-hidden rounded-[11px] border border-border">
                    <button onClick={() => ajustar(it.rqiProdutoId, -1, it.rqiQtdeEnviada)}
                            className="grid h-10 w-10 place-items-center text-[22px] font-semibold text-dim transition hover:bg-panel3">−</button>
                    <span className="num grid h-10 w-12 place-items-center border-x border-border text-[15px] font-bold text-text">{rec}</span>
                    <button onClick={() => ajustar(it.rqiProdutoId, 1, it.rqiQtdeEnviada)}
                            className="grid h-10 w-10 place-items-center text-[22px] font-semibold text-accent transition hover:bg-panel3">+</button>
                  </div>
                </div>
                {falta > 0 && (
                  <div className="mt-2.5 flex items-center gap-1.5 rounded-[9px] bg-warn-bg px-2.5 py-1.5 text-[11.5px] font-semibold text-warn">
                    <AlertTriangle size={13} strokeWidth={2} /> Faltam {falta} un.
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="h-2" />
      </div>

      <div className="flex-none border-t border-hair bg-panel px-3.5 py-3">
        {temFalta ? (
          <div className="mb-2.5 flex items-center gap-2 rounded-[10px] bg-warn-bg px-3 py-2 text-[12px] font-semibold text-warn">
            <AlertTriangle size={15} strokeWidth={1.9} />
            Recebimento parcial — um alerta irá à coordenação.
          </div>
        ) : (
          <div className="mb-2.5 flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-semibold text-ok"
               style={{ background: "color-mix(in srgb, var(--ok) 12%, transparent)" }}>
            <CheckCircle2 size={15} strokeWidth={1.9} /> Tudo conferido.
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={recusar} disabled={salvando}
                  className="flex-none rounded-[12px] border border-danger bg-danger-bg px-4 py-3 text-[13px] font-semibold text-danger">
            Recusar
          </button>
          <button onClick={confirmar} disabled={salvando}
                  className="flex-1 rounded-[12px] bg-accent py-3 text-[14px] font-bold text-white transition hover:brightness-105 disabled:opacity-60">
            {temFalta ? "Confirmar parcial" : "Confirmar recebimento"}
          </button>
        </div>
      </div>
    </div>
  );
}
