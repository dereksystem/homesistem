import { useEffect, useMemo, useState } from "react";
import api from "../../api/client.js";

const STATUS_COR = {
  ABERTO: "bg-blue-100 text-blue-700",
  RECEBIDO: "bg-green-100 text-green-700",
  CANCELADO: "bg-gray-200 text-gray-600",
};

export default function Compras() {
  const [pedidos, setPedidos] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [novaAberta, setNovaAberta] = useState(false);
  const [erro, setErro] = useState("");

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );
  const fornPorId = useMemo(
    () => Object.fromEntries(fornecedores.map((f) => [f.forId, f.forNome])),
    [fornecedores]
  );

  async function carregar() {
    const [p, f, pr] = await Promise.all([
      api.get("/pedidos-compra"),
      api.get("/fornecedores"),
      api.get("/produtos"),
    ]);
    setPedidos(p.data);
    setFornecedores(f.data);
    setProdutos(pr.data);
  }

  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
  }, []);

  async function acao(id, nome) {
    setErro("");
    try {
      await api.post(`/pedidos-compra/${id}/${nome}`);
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha na operação.");
    }
  }

  if (novaAberta) {
    return (
      <NovoPedido
        fornecedores={fornecedores}
        produtos={produtos}
        onCancelar={() => setNovaAberta(false)}
        onCriado={async () => {
          setNovaAberta(false);
          await carregar();
        }}
      />
    );
  }

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Pedidos de Compra</h1>
        <button
          onClick={() => setNovaAberta(true)}
          className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white"
        >
          + Novo pedido
        </button>
      </div>

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      {pedidos.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          Nenhum pedido de compra.
        </div>
      ) : (
        pedidos.map((p) => (
          <div key={p.pcoId} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-gray-700">
                Pedido #{p.pcoId} · {fornPorId[p.pcoFornecedorId] || `Fornecedor ${p.pcoFornecedorId}`}
              </span>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${STATUS_COR[p.pcoStatus]}`}>
                {p.pcoStatus}
              </span>
            </div>
            <ul className="mb-3 space-y-1 text-sm text-gray-600">
              {p.itens.map((it) => (
                <li key={it.pciId} className="flex justify-between">
                  <span>{prodPorId[it.pciProdutoId] || `Produto ${it.pciProdutoId}`}</span>
                  <span>
                    {it.pciQuantidade}
                    {it.pciValor != null && ` · R$ ${it.pciValor}`}
                  </span>
                </li>
              ))}
            </ul>
            {p.pcoStatus === "ABERTO" && (
              <div className="flex gap-2">
                <button
                  onClick={() => acao(p.pcoId, "receber")}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white"
                >
                  Marcar recebido
                </button>
                <button
                  onClick={() => acao(p.pcoId, "cancelar")}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-600"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        ))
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
  const [erro, setErro] = useState("");

  function adicionar() {
    const prod = produtos.find((p) => p.proId === Number(produtoId));
    if (!prod || quantidade <= 0) return;
    setItens((a) => [
      ...a,
      { produto_id: prod.proId, quantidade: Number(quantidade), valor: valor ? Number(valor) : null, nome: prod.proNome },
    ]);
    setProdutoId("");
    setQuantidade(1);
    setValor("");
  }

  async function salvar() {
    setErro("");
    if (!fornecedorId) return setErro("Selecione o fornecedor.");
    if (itens.length === 0) return setErro("Adicione ao menos um item.");
    try {
      await api.post("/pedidos-compra", {
        fornecedor_id: Number(fornecedorId),
        itens: itens.map(({ produto_id, quantidade, valor }) => ({ produto_id, quantidade, valor })),
      });
      await onCriado();
    } catch (e) {
      setErro(e.response?.data?.detail || "Não foi possível criar o pedido.");
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Novo pedido de compra</h1>
        <button onClick={onCancelar} className="text-sm text-gray-500">
          Cancelar
        </button>
      </div>

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1 block text-sm font-medium text-gray-700">Fornecedor</label>
        <select
          value={fornecedorId}
          onChange={(e) => setFornecedorId(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        >
          <option value="">Selecione…</option>
          {fornecedores.map((f) => (
            <option key={f.forId} value={f.forId}>
              {f.forNome}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <span className="mb-2 block text-sm font-semibold text-gray-700">Itens</span>
        <div className="mb-3 flex flex-wrap gap-2">
          <select
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-sm"
          >
            <option value="">Produto…</option>
            {produtos.map((p) => (
              <option key={p.proId} value={p.proId}>
                {p.proNome}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            placeholder="Qtd"
            className="w-20 rounded-lg border border-gray-300 px-2 py-2 text-sm"
          />
          <input
            type="number"
            step="0.01"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="R$ unit."
            className="w-24 rounded-lg border border-gray-300 px-2 py-2 text-sm"
          />
          <button onClick={adicionar} className="rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white">
            +
          </button>
        </div>

        {itens.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum item.</p>
        ) : (
          <ul className="space-y-1">
            {itens.map((it, i) => (
              <li key={i} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-800">
                  {it.nome} <span className="text-gray-500">× {it.quantidade}</span>
                </span>
                <button onClick={() => setItens((a) => a.filter((_, j) => j !== i))} className="text-red-500">
                  remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button onClick={salvar} className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white">
        Salvar pedido
      </button>
    </div>
  );
}
