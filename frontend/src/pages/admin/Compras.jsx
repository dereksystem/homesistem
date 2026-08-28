import { useEffect, useMemo, useState } from "react";
import { Plus, ShoppingCart } from "lucide-react";
import api from "../../api/client.js";
import { Badge, Btn, Card, EmptyState, Input, PageHeader, Select, SkeletonList } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";

const STATUS_BADGE = {
  ABERTO: { cor: "#0ea5e9", bg: "color-mix(in srgb, #0ea5e9 14%, transparent)" },
  RECEBIDO: { cor: "var(--ok)", bg: "color-mix(in srgb, var(--ok) 14%, transparent)" },
  CANCELADO: { cor: "var(--dim)", bg: "var(--panel3)" },
};

export default function Compras() {
  const [pedidos, setPedidos] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [novaAberta, setNovaAberta] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );
  const fornPorId = useMemo(
    () => Object.fromEntries(fornecedores.map((f) => [f.forId, f.forNome])),
    [fornecedores]
  );

  async function carregar() {
    try {
      const [p, f, pr] = await Promise.all([
        api.get("/pedidos-compra"),
        api.get("/fornecedores"),
        api.get("/produtos"),
      ]);
      setPedidos(p.data);
      setFornecedores(f.data);
      setProdutos(pr.data);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function acao(id, nome) {
    try {
      await api.post(`/pedidos-compra/${id}/${nome}`);
      await carregar();
      toast.success(nome === "receber" ? "Pedido recebido." : "Pedido cancelado.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha na operação.");
    }
  }

  if (novaAberta) {
    return (
      <NovoPedido
        fornecedores={fornecedores}
        produtos={produtos}
        onCancelar={() => setNovaAberta(false)}
        onCriado={async () => { setNovaAberta(false); await carregar(); }}
      />
    );
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="Pedidos de compra" subtitle="Fornecedor → Farmácia Central">
        <Btn onClick={() => setNovaAberta(true)}>
          <Plus size={14} strokeWidth={2.2} /> Novo pedido
        </Btn>
      </PageHeader>

      {carregando ? (
        <SkeletonList rows={4} />
      ) : pedidos.length === 0 ? (
        <EmptyState Icone={ShoppingCart} titulo="Nenhum pedido de compra"
                    descricao="Crie um pedido de compra ao fornecedor para repor a farmácia central.">
          <Btn onClick={() => setNovaAberta(true)}><Plus size={14} strokeWidth={2.2} /> Novo pedido</Btn>
        </EmptyState>
      ) : (
        <div className="space-y-2.5">
          {pedidos.map((p) => {
            const b = STATUS_BADGE[p.pcoStatus] || {};
            return (
              <Card key={p.pcoId} className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-text">
                    <span className="mono">#{p.pcoId}</span> · {fornPorId[p.pcoFornecedorId] || `Fornecedor ${p.pcoFornecedorId}`}
                  </span>
                  <Badge cor={b.cor} bg={b.bg}>{p.pcoStatus}</Badge>
                </div>
                <ul className="mb-3 space-y-1 text-[12.5px] text-dim">
                  {p.itens.map((it) => (
                    <li key={it.pciId} className="flex justify-between">
                      <span>{prodPorId[it.pciProdutoId] || `Produto ${it.pciProdutoId}`}</span>
                      <span className="num">{it.pciQuantidade}{it.pciValor != null && ` · R$ ${it.pciValor}`}</span>
                    </li>
                  ))}
                </ul>
                {p.pcoStatus === "ABERTO" && (
                  <div className="flex gap-2">
                    <Btn onClick={() => acao(p.pcoId, "receber")}>Marcar recebido</Btn>
                    <Btn variant="ghost" onClick={() => acao(p.pcoId, "cancelar")}>Cancelar</Btn>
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

function NovoPedido({ fornecedores, produtos, onCancelar, onCriado }) {
  const [fornecedorId, setFornecedorId] = useState("");
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [valor, setValor] = useState("");
  const [itens, setItens] = useState([]);
  const toast = useToast();

  function adicionar() {
    const prod = produtos.find((p) => p.proId === Number(produtoId));
    if (!prod || quantidade <= 0) return;
    setItens((a) => [
      ...a,
      { produto_id: prod.proId, quantidade: Number(quantidade), valor: valor ? Number(valor) : null, nome: prod.proNome },
    ]);
    setProdutoId(""); setQuantidade(1); setValor("");
  }

  async function salvar() {
    if (!fornecedorId) return toast.error("Selecione o fornecedor.");
    if (itens.length === 0) return toast.error("Adicione ao menos um item.");
    try {
      await api.post("/pedidos-compra", {
        fornecedor_id: Number(fornecedorId),
        itens: itens.map(({ produto_id, quantidade, valor }) => ({ produto_id, quantidade, valor })),
      });
      toast.success("Pedido de compra criado.");
      await onCriado();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível criar o pedido.");
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Novo pedido de compra" subtitle="Fornecedor → Farmácia Central">
        <Btn variant="ghost" onClick={onCancelar}>Cancelar</Btn>
      </PageHeader>

      <Card className="mb-3 p-4">
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Fornecedor</label>
        <Select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)}>
          <option value="">Selecione…</option>
          {fornecedores.map((f) => <option key={f.forId} value={f.forId}>{f.forNome}</option>)}
        </Select>
      </Card>

      <Card className="mb-3 p-4">
        <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Itens</span>
        <div className="mb-3 flex flex-wrap gap-2">
          <Select className="min-w-[160px] flex-1" value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
            <option value="">Produto…</option>
            {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
          </Select>
          <Input className="w-20" type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} placeholder="Qtd" />
          <Input className="w-24" type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="R$ unit." />
          <Btn onClick={adicionar} className="w-10 px-0"><Plus size={14} strokeWidth={2.2} /></Btn>
        </div>

        {itens.length === 0 ? (
          <p className="text-[12.5px] text-faint">Nenhum item.</p>
        ) : (
          <ul className="space-y-1">
            {itens.map((it, i) => (
              <li key={i} className="flex items-center justify-between rounded-lg bg-panel2 px-3 py-2 text-[12.5px]">
                <span className="text-text">{it.nome} <span className="num text-dim">× {it.quantidade}</span></span>
                <button onClick={() => setItens((a) => a.filter((_, j) => j !== i))} className="text-[11.5px] font-semibold text-danger hover:underline">remover</button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Btn onClick={salvar} className="h-[38px] w-full">Salvar pedido</Btn>
    </div>
  );
}
