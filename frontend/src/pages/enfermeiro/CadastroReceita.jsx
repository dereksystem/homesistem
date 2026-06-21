import { useEffect, useMemo, useState } from "react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";

export default function CadastroReceita() {
  const { paciente } = usePaciente();
  const [receitas, setReceitas] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

  // form
  const [observacao, setObservacao] = useState("");
  const [permanente, setPermanente] = useState(true);
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");
  const [produtoId, setProdutoId] = useState("");
  const [dose, setDose] = useState("");
  const [frequencia, setFrequencia] = useState("");
  const [consumo, setConsumo] = useState("");
  const [orientacoes, setOrientacoes] = useState("");
  const [itens, setItens] = useState([]);

  const prodPorId = useMemo(
    () => Object.fromEntries(produtos.map((p) => [p.proId, p.proNome])),
    [produtos]
  );

  async function carregar() {
    const [r, p] = await Promise.all([
      api.get(`/pacientes/${paciente.pacId}/receitas`),
      api.get("/produtos"),
    ]);
    setReceitas(r.data);
    setProdutos(p.data);
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function adicionarItem() {
    const prod = produtos.find((p) => p.proId === Number(produtoId));
    if (!prod) return;
    setItens((a) => [
      ...a,
      {
        produto_id: prod.proId,
        nome: prod.proNome,
        dose,
        frequencia,
        consumo_diario: consumo ? Number(consumo) : null,
        orientacoes,
      },
    ]);
    setProdutoId(""); setDose(""); setFrequencia(""); setConsumo(""); setOrientacoes("");
  }

  async function salvar() {
    setErro(""); setOk("");
    if (itens.length === 0) return setErro("Adicione ao menos um medicamento.");
    if (!permanente && !periodoInicio) return setErro("Informe o início da validade ou marque como permanente.");
    try {
      await api.post(`/pacientes/${paciente.pacId}/receitas`, {
        observacao,
        permanente,
        periodo_inicio: permanente ? null : periodoInicio,
        periodo_fim: permanente ? null : (periodoFim || null),
        itens: itens.map(({ produto_id, dose, frequencia, consumo_diario, orientacoes }) => ({
          produto_id, dose, frequencia, consumo_diario, orientacoes,
        })),
      });
      setItens([]); setObservacao(""); setPeriodoInicio(""); setPeriodoFim("");
      setOk("Receita cadastrada.");
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Não foi possível salvar a receita.");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-gray-800">Receitas</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}
      {ok && <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{ok}</div>}

      {/* Nova receita */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-2 font-semibold text-gray-700">Nova receita</p>

        <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={permanente} onChange={(e) => setPermanente(e.target.checked)} />
          Uso contínuo (permanente)
        </label>

        {!permanente && (
          <div className="mb-3 flex gap-2">
            <div className="flex-1">
              <label className="text-xs text-gray-500">Início da validade</label>
              <input type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)}
                     className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm" />
            </div>
            <div className="flex-1">
              <label className="text-xs text-gray-500">Fim (opcional)</label>
              <input type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)}
                     className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm" />
            </div>
          </div>
        )}

        <input
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          placeholder="Observação (opcional)"
          className="mb-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />

        <div className="space-y-2 rounded-lg bg-gray-50 p-3">
          <select
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm"
          >
            <option value="">Medicamento…</option>
            {produtos.map((p) => (
              <option key={p.proId} value={p.proId}>{p.proNome}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Dose (1 cp)"
                   className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-sm" />
            <input value={frequencia} onChange={(e) => setFrequencia(e.target.value)} placeholder="Freq. (8/8h)"
                   className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-sm" />
          </div>
          <input value={consumo} onChange={(e) => setConsumo(e.target.value)} type="number" min="0" step="0.1"
                 placeholder="Consumo diário (qtd/dia) — define o estoque mínimo"
                 className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm" />
          <textarea value={orientacoes} onChange={(e) => setOrientacoes(e.target.value)} rows="2"
                    placeholder="Orientações de administração (ex.: após as refeições)"
                    className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm" />
          <button onClick={adicionarItem} disabled={!produtoId}
                  className="w-full rounded-lg bg-gray-800 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Adicionar medicamento
          </button>
        </div>

        {itens.length > 0 && (
          <ul className="mt-3 space-y-1">
            {itens.map((it, i) => (
              <li key={i} className="flex items-center justify-between rounded-lg bg-brand-50 px-3 py-2 text-sm">
                <span className="text-gray-800">
                  {it.nome}
                  {it.consumo_diario ? <span className="text-gray-500"> · {it.consumo_diario}/dia</span> : null}
                </span>
                <button onClick={() => setItens((a) => a.filter((_, j) => j !== i))} className="text-red-500">
                  remover
                </button>
              </li>
            ))}
          </ul>
        )}

        <button onClick={salvar} className="mt-3 w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white">
          Salvar receita
        </button>
      </div>

      {/* Receitas existentes */}
      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase text-gray-500">Receitas do paciente</h2>
        {receitas.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">Nenhuma receita.</p>
        ) : (
          receitas.map((r) => (
            <div key={r.recId} className="mb-2 rounded-2xl bg-white p-4 shadow-sm">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">
                  Receita #{r.recId} {r.recPermanente ? "· contínua" : ""}
                </span>
                <span className="text-xs text-gray-400">{r.recData}</span>
              </div>
              <ul className="text-sm text-gray-600">
                {r.itens.map((it) => (
                  <li key={it.rciId}>
                    {prodPorId[it.rciProdutoId] || `Produto ${it.rciProdutoId}`}
                    {it.rciDose ? ` — ${it.rciDose}` : ""}
                    {it.rciFrequencia ? ` ${it.rciFrequencia}` : ""}
                    {it.rciConsumoDiario ? ` (${it.rciConsumoDiario}/dia)` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
