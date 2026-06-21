import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/client.js";

export default function ReceberPedido() {
  const { reqId } = useParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(null);
  const [produtos, setProdutos] = useState([]);
  const [recebido, setRecebido] = useState({}); // produtoId -> qtd recebida
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  useEffect(() => {
    Promise.all([api.get(`/requisicoes/${reqId}`), api.get("/produtos")])
      .then(([r, p]) => {
        setPedido(r.data);
        setProdutos(p.data);
        // Padrão: recebido = enviado (caminho feliz).
        const inicial = {};
        r.data.itens.forEach((it) => {
          inicial[it.rqiProdutoId] = it.rqiQtdeEnviada;
        });
        setRecebido(inicial);
      })
      .catch(() => setErro("Não foi possível carregar o pedido."));
  }, [reqId]);

  if (erro) return <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>;
  if (!pedido) return <p className="text-gray-500">Carregando…</p>;

  const faltantes = pedido.itens.filter(
    (it) => Number(recebido[it.rqiProdutoId] ?? 0) < it.rqiQtdeEnviada
  );
  const temFalta = faltantes.length > 0;

  function setQtd(produtoId, valor, max) {
    let v = valor === "" ? "" : Math.max(0, Math.min(Number(valor), max));
    setRecebido((r) => ({ ...r, [produtoId]: v }));
  }

  async function confirmar() {
    setErro("");
    setSalvando(true);
    try {
      await api.post(`/requisicoes/${reqId}/receber`, {
        itens: pedido.itens.map((it) => ({
          produto_id: it.rqiProdutoId,
          quantidade_recebida: Number(recebido[it.rqiProdutoId] ?? 0),
        })),
      });
      navigate("/", { replace: true });
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao confirmar o recebimento.");
    } finally {
      setSalvando(false);
    }
  }

  async function recusar() {
    setErro("");
    setSalvando(true);
    try {
      await api.post(`/requisicoes/${reqId}/recusar`, { motivo: "Recusado no recebimento" });
      navigate("/", { replace: true });
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao recusar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">Receber pedido #{pedido.reqId}</h1>
      <p className="text-sm text-gray-500">Confira a quantidade recebida de cada medicamento.</p>

      <div className="space-y-2">
        {pedido.itens.map((it) => {
          const rec = recebido[it.rqiProdutoId];
          const falta = it.rqiQtdeEnviada - Number(rec ?? 0);
          return (
            <div key={it.rqiId} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium text-gray-800">
                  {prodPorId[it.rqiProdutoId] || `Produto ${it.rqiProdutoId}`}
                </span>
                <span className="text-xs text-gray-500">enviado: {it.rqiQtdeEnviada}</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-sm text-gray-600">Recebido:</label>
                <input
                  type="number" min="0" max={it.rqiQtdeEnviada} value={rec ?? ""}
                  onChange={(e) => setQtd(it.rqiProdutoId, e.target.value, it.rqiQtdeEnviada)}
                  className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                {falta > 0 && <span className="text-sm font-semibold text-amber-600">falta {falta}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mensagem de status do recebimento */}
      {temFalta ? (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          <p className="font-semibold">Recebimento parcial</p>
          <p>Faltando: {faltantes.map((it) => prodPorId[it.rqiProdutoId]).join(", ")}. Um alerta será enviado à coordenação.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-green-50 p-3 text-sm text-green-700">
          Tudo conferido — confirmar o recebimento total.
        </div>
      )}

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="space-y-2">
        <button onClick={confirmar} disabled={salvando}
                className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white disabled:opacity-60">
          {temFalta ? "Confirmar recebimento parcial" : "Confirmar recebimento total"}
        </button>
        <button onClick={recusar} disabled={salvando}
                className="w-full rounded-lg border border-red-200 bg-red-50 py-2.5 font-semibold text-red-700">
          Recusar pedido
        </button>
      </div>
    </div>
  );
}
