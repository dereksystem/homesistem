import { useEffect, useMemo, useState } from "react";
import api from "../api/client.js";
import ScannerModal from "../components/ScannerModal.jsx";

const STATUS = {
  PEDIDO: { rotulo: "Aguardando separação", cor: "bg-gray-100 text-gray-600" },
  ENVIADO: { rotulo: "Enviado", cor: "bg-blue-100 text-blue-700" },
  ENTREGUE: { rotulo: "Entregue", cor: "bg-indigo-100 text-indigo-700" },
  CONFIRMADO: { rotulo: "Confirmado", cor: "bg-green-100 text-green-700" },
  CONFIRMADO_COM_FALTA: { rotulo: "Confirmado c/ falta", cor: "bg-amber-100 text-amber-800" },
  RECUSADO: { rotulo: "Recusado", cor: "bg-red-100 text-red-700" },
};

export default function Pedidos() {
  const [requisicoes, setRequisicoes] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [novaAberta, setNovaAberta] = useState(false);
  const [erro, setErro] = useState("");

  const produtoPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p])),
    [produtos]
  );

  async function carregar() {
    const [r, p, pr] = await Promise.all([
      api.get("/requisicoes"),
      api.get("/pacientes"),
      api.get("/produtos"),
    ]);
    setRequisicoes(r.data);
    setPacientes(p.data);
    setProdutos(pr.data);
  }

  useEffect(() => {
    carregar().catch(() => setErro("Não foi possível carregar os dados."));
  }, []);

  async function acao(id, nome) {
    setErro("");
    try {
      await api.post(`/requisicoes/${id}/${nome}`);
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha na operação.");
    }
  }

  if (novaAberta) {
    return (
      <NovaRequisicao
        pacientes={pacientes}
        produtos={produtos}
        onCancelar={() => setNovaAberta(false)}
        onCriada={async () => {
          setNovaAberta(false);
          await carregar();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-800">Pedidos</h2>
        <button
          onClick={() => setNovaAberta(true)}
          className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white"
        >
          + Nova
        </button>
      </div>

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      {requisicoes.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          Nenhuma requisição ainda. Toque em <b>+ Nova</b>.
        </div>
      ) : (
        requisicoes.map((req) => (
          <CardRequisicao
            key={req.reqId}
            req={req}
            produtoPorId={produtoPorId}
            onAcao={acao}
          />
        ))
      )}
    </div>
  );
}

function CardRequisicao({ req, produtoPorId, onAcao }) {
  const st = STATUS[req.reqStatus] || { rotulo: req.reqStatus, cor: "bg-gray-100" };
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-700">Requisição #{req.reqId}</span>
        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${st.cor}`}>{st.rotulo}</span>
      </div>

      <ul className="mb-3 space-y-1 text-sm text-gray-600">
        {req.itens.map((it) => (
          <li key={it.rqiId} className="flex justify-between">
            <span>{produtoPorId[it.rqiProdutoId]?.proNome || `Produto ${it.rqiProdutoId}`}</span>
            <span>
              {it.rqiQtdeAtendida > 0 ? `${it.rqiQtdeAtendida}/` : ""}
              {it.rqiQtdeSolicitada}
              {it.rqiFalta > 0 && <span className="ml-1 text-amber-600">(falta {it.rqiFalta})</span>}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        {req.reqStatus === "PEDIDO" && (
          <Botao texto="Enviar (farmácia)" onClick={() => onAcao(req.reqId, "enviar")} />
        )}
        {req.reqStatus === "ENVIADO" && (
          <Botao texto="Recebi" onClick={() => onAcao(req.reqId, "entregar")} />
        )}
        {req.reqStatus === "ENTREGUE" && (
          <>
            <Botao texto="Confirmar" onClick={() => onAcao(req.reqId, "confirmar")} />
            <Botao texto="Recusar" variante="erro" onClick={() => onAcao(req.reqId, "recusar")} />
          </>
        )}
      </div>
    </div>
  );
}

function Botao({ texto, onClick, variante }) {
  const cor =
    variante === "erro"
      ? "border-red-200 bg-red-50 text-red-700"
      : "bg-brand-600 text-white";
  return (
    <button onClick={onClick} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${cor}`}>
      {texto}
    </button>
  );
}

function NovaRequisicao({ pacientes, produtos, onCancelar, onCriada }) {
  const [pacienteId, setPacienteId] = useState("");
  const [urgencia, setUrgencia] = useState("PADRAO");
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [itens, setItens] = useState([]); // {produto_id, quantidade, nome}
  const [scannerAberto, setScannerAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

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

  async function enviar() {
    setErro("");
    if (!pacienteId) return setErro("Selecione o paciente.");
    if (itens.length === 0) return setErro("Adicione ao menos um item.");
    setEnviando(true);
    try {
      await api.post("/requisicoes", {
        paciente_id: Number(pacienteId),
        urgencia,
        itens: itens.map(({ produto_id, quantidade }) => ({ produto_id, quantidade })),
      });
      await onCriada();
    } catch (e) {
      setErro(e.response?.data?.detail || "Não foi possível criar a requisição.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      {scannerAberto && (
        <ScannerModal onDetected={bipou} onClose={() => setScannerAberto(false)} />
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-800">Nova requisição</h2>
        <button onClick={onCancelar} className="text-sm text-gray-500">
          Cancelar
        </button>
      </div>

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <label className="mb-1 block text-sm font-medium text-gray-700">Paciente</label>
        <select
          value={pacienteId}
          onChange={(e) => setPacienteId(e.target.value)}
          className="mb-3 w-full rounded-lg border border-gray-300 px-3 py-2"
        >
          <option value="">Selecione…</option>
          {pacientes.map((p) => (
            <option key={p.pacId} value={p.pacId}>
              {p.pacNome}
            </option>
          ))}
        </select>

        <label className="mb-1 block text-sm font-medium text-gray-700">Urgência</label>
        <select
          value={urgencia}
          onChange={(e) => setUrgencia(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        >
          <option value="PADRAO">Padrão</option>
          <option value="RAPIDO">Rápido</option>
          <option value="EMERGENCIA">Emergência</option>
        </select>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-700">Itens</span>
          <button
            onClick={() => setScannerAberto(true)}
            className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Bipar
          </button>
        </div>

        <div className="mb-3 flex gap-2">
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
            className="w-16 rounded-lg border border-gray-300 px-2 py-2 text-sm"
          />
          <button
            onClick={() => {
              adicionar(produtoId, quantidade);
              setProdutoId("");
              setQuantidade(1);
            }}
            className="rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white"
          >
            +
          </button>
        </div>

        {itens.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum item. Adicione manualmente ou bipe.</p>
        ) : (
          <ul className="space-y-1">
            {itens.map((it) => (
              <li
                key={it.produto_id}
                className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
              >
                <span className="text-gray-800">
                  {it.nome} <span className="text-gray-500">× {it.quantidade}</span>
                </span>
                <button
                  onClick={() => setItens((a) => a.filter((x) => x.produto_id !== it.produto_id))}
                  className="text-red-500"
                >
                  remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        onClick={enviar}
        disabled={enviando}
        className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Enviar requisição"}
      </button>
    </div>
  );
}
