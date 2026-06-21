import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import ScannerModal from "../../components/ScannerModal.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";

export default function NovoPedido() {
  const { paciente } = usePaciente();
  const navigate = useNavigate();
  const [produtos, setProdutos] = useState([]);
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [urgencia, setUrgencia] = useState("PADRAO");
  const [itens, setItens] = useState([]);
  const [scannerAberto, setScannerAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.get("/produtos").then((r) => setProdutos(r.data)).catch(() => {});
  }, []);

  function adicionar(prodId, qtd) {
    const prod = produtos.find((p) => p.proId === Number(prodId));
    if (!prod || qtd <= 0) return;
    setItens((atual) => {
      const existe = atual.find((i) => i.produto_id === prod.proId);
      if (existe) {
        return atual.map((i) =>
          i.produto_id === prod.proId ? { ...i, quantidade: i.quantidade + Number(qtd) } : i
        );
      }
      return [...atual, { produto_id: prod.proId, quantidade: Number(qtd), nome: prod.proNome }];
    });
  }

  async function bipou(ean) {
    setScannerAberto(false);
    try {
      const { data } = await api.get(`/produtos/por-ean/${ean}`);
      adicionar(data.proId, 1);
    } catch {
      setErro(`Nenhum produto com o código ${ean}.`);
    }
  }

  async function sugerirFalta() {
    setErro("");
    try {
      const { data } = await api.get(`/pacientes/${paciente.pacId}/estoque-baixo`);
      data.filter((i) => i.abaixo && i.sugestaoRepor > 0).forEach((i) =>
        adicionar(i.produtoId, i.sugestaoRepor)
      );
    } catch {
      /* ignora */
    }
  }

  async function enviar() {
    setErro("");
    if (itens.length === 0) return setErro("Adicione ao menos um item.");
    setEnviando(true);
    try {
      await api.post("/requisicoes", {
        paciente_id: paciente.pacId,
        urgencia,
        itens: itens.map(({ produto_id, quantidade }) => ({ produto_id, quantidade })),
      });
      navigate("/", { replace: true });
    } catch (e) {
      setErro(e.response?.data?.detail || "Não foi possível criar o pedido.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      {scannerAberto && <ScannerModal onDetected={bipou} onClose={() => setScannerAberto(false)} />}

      <h1 className="text-xl font-bold text-gray-800">Realizar pedido</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1 block text-sm font-medium text-gray-700">Urgência</label>
        <select value={urgencia} onChange={(e) => setUrgencia(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2">
          <option value="PADRAO">Padrão</option>
          <option value="RAPIDO">Rápido</option>
          <option value="EMERGENCIA">Emergência</option>
        </select>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-700">Itens</span>
          <div className="flex gap-2">
            <button onClick={sugerirFalta} className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
              Itens em falta
            </button>
            <button onClick={() => setScannerAberto(true)} className="rounded-lg bg-gray-800 px-2 py-1 text-xs font-semibold text-white">
              Bipar
            </button>
          </div>
        </div>

        <div className="mb-3 flex gap-2">
          <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)}
                  className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-sm">
            <option value="">Produto…</option>
            {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
          </select>
          <input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)}
                 className="w-16 rounded-lg border border-gray-300 px-2 py-2 text-sm" />
          <button onClick={() => { adicionar(produtoId, quantidade); setProdutoId(""); setQuantidade(1); }}
                  className="rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white">+</button>
        </div>

        {itens.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum item.</p>
        ) : (
          <ul className="space-y-1">
            {itens.map((it) => (
              <li key={it.produto_id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-800">{it.nome} <span className="text-gray-500">× {it.quantidade}</span></span>
                <button onClick={() => setItens((a) => a.filter((x) => x.produto_id !== it.produto_id))} className="text-red-500">
                  remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button onClick={enviar} disabled={enviando}
              className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white disabled:opacity-60">
        {enviando ? "Enviando…" : "Enviar pedido"}
      </button>
    </div>
  );
}
