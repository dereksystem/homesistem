import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, ScanLine, Search, Trash2 } from "lucide-react";
import api from "../../api/client.js";
import ScannerModal from "../../components/ScannerModal.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";

const URGENCIAS = [
  { id: "PADRAO", rotulo: "Padrão" },
  { id: "RAPIDO", rotulo: "Rápido" },
  { id: "EMERGENCIA", rotulo: "Emergência" },
];

export default function NovoPedido() {
  const { paciente } = usePaciente();
  const navigate = useNavigate();
  const [produtos, setProdutos] = useState([]);
  const [estoqueMap, setEstoqueMap] = useState({}); // proId -> {total, minimoSugerido, abaixo}
  const [busca, setBusca] = useState("");
  const [carrinho, setCarrinho] = useState([]); // {proId, nome, qty}
  const [urgencia, setUrgencia] = useState("PADRAO");
  const [scannerAberto, setScannerAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  useEffect(() => {
    Promise.all([
      api.get("/produtos"),
      api.get(`/pacientes/${paciente.pacId}/estoque`).catch(() => ({ data: { itens: [] } })),
    ])
      .then(([p, e]) => {
        setProdutos(p.data);
        setEstoqueMap(Object.fromEntries((e.data.itens || []).map((i) => [i.produtoId, i])));
      })
      .catch(() => toast.error("Falha ao carregar produtos."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paciente.pacId]);

  function adicionar(prod, qtd = 1) {
    if (!prod) return;
    setCarrinho((c) => {
      const existe = c.find((i) => i.proId === prod.proId);
      if (existe) return c.map((i) => i.proId === prod.proId ? { ...i, qty: i.qty + qtd } : i);
      return [...c, { proId: prod.proId, nome: prod.proNome, qty: qtd }];
    });
    setBusca("");
  }

  function ajustar(proId, d) {
    setCarrinho((c) =>
      c.map((i) => i.proId === proId ? { ...i, qty: Math.max(0, i.qty + d) } : i).filter((i) => i.qty > 0)
    );
  }

  async function bipou(ean) {
    setScannerAberto(false);
    try {
      const { data } = await api.get(`/produtos/por-ean/${ean}`);
      adicionar({ proId: data.proId, proNome: data.proNome });
    } catch {
      toast.error(`Nenhum produto com o código ${ean}.`);
    }
  }

  // Resultados da busca por nome ou EAN (exclui o que já está no carrinho).
  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return [];
    const noCarrinho = new Set(carrinho.map((i) => i.proId));
    return produtos
      .filter((p) => !noCarrinho.has(p.proId) &&
        (p.proNome.toLowerCase().includes(q) || (p.proEan || "").includes(q)))
      .slice(0, 8);
  }, [busca, produtos, carrinho]);

  const totalUnidades = carrinho.reduce((s, i) => s + i.qty, 0);

  async function enviar() {
    if (carrinho.length === 0) return toast.error("Adicione ao menos um item.");
    setEnviando(true);
    try {
      await api.post("/requisicoes", {
        paciente_id: paciente.pacId,
        urgencia,
        itens: carrinho.map((i) => ({ produto_id: i.proId, quantidade: i.qty })),
      });
      toast.success("Pedido enviado.");
      navigate("/pedidos/historico", { replace: true });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível criar o pedido.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex h-full flex-col animate-[fadein_.2s_ease]">
      {scannerAberto && <ScannerModal onDetected={bipou} onClose={() => setScannerAberto(false)} />}

      {/* Cabeçalho fixo: urgência + busca */}
      <div className="flex-none border-b border-hair bg-panel px-3.5 py-3">
        <div className="mb-2.5 flex items-center gap-1 rounded-[10px] border border-border bg-panel2 p-0.5 text-[12px] font-semibold">
          {URGENCIAS.map((u) => (
            <button key={u.id} onClick={() => setUrgencia(u.id)}
                    className="flex-1 rounded-lg py-1.5 transition"
                    style={urgencia === u.id ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>
              {u.rotulo}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={15} strokeWidth={1.8} className="pointer-events-none absolute left-2.5 top-[11px] text-faint" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus
                   placeholder="Buscar por nome ou código de barras…"
                   className="h-[38px] w-full rounded-lg border border-border bg-panel pl-8 pr-3 text-[13px] text-text outline-none placeholder:text-faint focus:border-accent" />
          </div>
          <button onClick={() => setScannerAberto(true)}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-[12.5px] font-bold text-white transition hover:brightness-105">
            <ScanLine size={16} strokeWidth={2} /> Bipar
          </button>
        </div>
      </div>

      <div className="scr flex-1 overflow-y-auto px-3.5 py-3">
        {/* Resultados da busca */}
        {busca.trim() && (
          <div className="mb-4">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Resultados</div>
            {resultados.length === 0 ? (
              <p className="rounded-[12px] border border-dashed border-border bg-panel p-4 text-center text-[12.5px] text-faint">
                Nenhum produto encontrado para “{busca}”.
              </p>
            ) : (
              <div className="space-y-1.5">
                {resultados.map((p) => {
                  const est = estoqueMap[p.proId];
                  return (
                    <button key={p.proId} onClick={() => adicionar(p)}
                            className="flex w-full items-center gap-3 rounded-[12px] border border-border bg-panel p-3 text-left shadow-token transition hover:border-accent">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-text">{p.proNome}</div>
                        <div className="mt-px text-[11.5px] text-dim">
                          {p.proEan ? <span className="mono">{p.proEan}</span> : <span className="text-faint">sem código</span>}
                          {est && <> · em casa <b className="num" style={{ color: est.abaixo ? "var(--warn)" : "var(--text)" }}>{est.total}</b></>}
                        </div>
                      </div>
                      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-mint text-accent">
                        <Plus size={17} strokeWidth={2.2} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Carrinho */}
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">No pedido</div>
        {carrinho.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-border bg-panel p-8 text-center text-[12.5px] text-faint">
            Use a busca ou o leitor para adicionar itens.
          </div>
        ) : (
          <div className="space-y-2.5">
            {carrinho.map((i) => (
              <div key={i.proId} className="flex items-center gap-3 rounded-[14px] border border-border bg-panel p-3 shadow-token"
                   style={{ borderColor: "var(--accent)", background: "color-mix(in srgb, var(--accent) 5%, var(--panel))" }}>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-bold text-text">{i.nome}</div>
                </div>
                <div className="flex flex-none items-center overflow-hidden rounded-[11px] border border-border bg-panel">
                  <button onClick={() => ajustar(i.proId, -1)} className="grid h-[38px] w-9 place-items-center text-[20px] font-semibold text-dim transition hover:bg-panel3">−</button>
                  <span className="num grid h-[38px] w-9 place-items-center border-x border-border text-[14px] font-bold text-accent">{i.qty}</span>
                  <button onClick={() => ajustar(i.proId, 1)} className="grid h-[38px] w-9 place-items-center text-[20px] font-semibold text-accent transition hover:bg-panel3">+</button>
                </div>
                <button onClick={() => setCarrinho((c) => c.filter((x) => x.proId !== i.proId))}
                        className="grid h-9 w-9 flex-none place-items-center rounded-lg text-faint transition hover:bg-panel3 hover:text-danger">
                  <Trash2 size={16} strokeWidth={1.8} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="h-2" />
      </div>

      {/* Rodapé fixo */}
      <div className="flex flex-none items-center gap-3 border-t border-hair bg-panel px-3.5 py-3">
        <div className="flex-1">
          <div className="text-[11.5px] text-dim">{carrinho.length} {carrinho.length === 1 ? "item" : "itens"}</div>
          <div className="num text-[15px] font-extrabold text-text">{totalUnidades} un.</div>
        </div>
        <button onClick={enviar} disabled={enviando || carrinho.length === 0}
                className="rounded-[12px] bg-accent px-6 py-3 text-[14px] font-bold text-white transition hover:brightness-105 disabled:opacity-50">
          {enviando ? "Enviando…" : "Enviar pedido"}
        </button>
      </div>
    </div>
  );
}
