import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { Badge } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";

export default function CadastroReceita() {
  const { paciente } = usePaciente();
  const [receitas, setReceitas] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [abrirForm, setAbrirForm] = useState(false);
  const toast = useToast();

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
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function adicionarItem() {
    const prod = produtos.find((p) => p.proId === Number(produtoId));
    if (!prod) return;
    setItens((a) => [...a, {
      produto_id: prod.proId, nome: prod.proNome, dose, frequencia,
      consumo_diario: consumo ? Number(consumo) : null, orientacoes,
    }]);
    setProdutoId(""); setDose(""); setFrequencia(""); setConsumo(""); setOrientacoes("");
  }

  async function salvar() {
    if (itens.length === 0) return toast.error("Adicione ao menos um medicamento.");
    if (!permanente && !periodoInicio) return toast.error("Informe o início da validade ou marque como permanente.");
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
      setItens([]); setObservacao(""); setPeriodoInicio(""); setPeriodoFim(""); setAbrirForm(false);
      toast.success("Receita cadastrada.");
      await carregar();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível salvar a receita.");
    }
  }

  const campo = "w-full rounded-lg border border-border bg-panel px-2.5 py-2 text-[13px] text-text outline-none placeholder:text-faint focus:border-accent";

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      <button onClick={() => setAbrirForm((v) => !v)}
              className="mb-4 flex h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-mint text-[14px] font-bold text-accent"
              style={{ border: "1.5px dashed color-mix(in srgb, var(--accent) 40%, transparent)" }}>
        <Plus size={18} strokeWidth={2.2} /> Cadastrar nova receita
      </button>

      {abrirForm && (
        <div className="mb-4 rounded-[16px] border border-border bg-panel p-4 shadow-token">
          <label className="mb-2 flex items-center gap-2 text-[13px] text-text">
            <input type="checkbox" className="accent-[var(--accent)]" checked={permanente} onChange={(e) => setPermanente(e.target.checked)} />
            Uso contínuo (permanente)
          </label>

          {!permanente && (
            <div className="mb-3 flex gap-2">
              <div className="flex-1">
                <label className="text-[11px] text-faint">Início</label>
                <input type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)} className={campo} />
              </div>
              <div className="flex-1">
                <label className="text-[11px] text-faint">Fim (opcional)</label>
                <input type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)} className={campo} />
              </div>
            </div>
          )}

          <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Observação (opcional)" className={`${campo} mb-3`} />

          <div className="space-y-2 rounded-[12px] bg-panel2 p-3">
            <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)} className={campo}>
              <option value="">Medicamento…</option>
              {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
            </select>
            <div className="flex gap-2">
              <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Dose (1 cp)" className={campo} />
              <input value={frequencia} onChange={(e) => setFrequencia(e.target.value)} placeholder="Freq. (8/8h)" className={campo} />
            </div>
            <input value={consumo} onChange={(e) => setConsumo(e.target.value)} type="number" min="0" step="0.1"
                   placeholder="Consumo diário (qtd/dia) — define o estoque mínimo" className={campo} />
            <textarea value={orientacoes} onChange={(e) => setOrientacoes(e.target.value)} rows="2"
                      placeholder="Orientações (ex.: após as refeições)" className={campo} />
            <button onClick={adicionarItem} disabled={!produtoId}
                    className="w-full rounded-lg py-2 text-[13px] font-semibold text-white disabled:opacity-50"
                    style={{ background: "var(--text)", color: "var(--bg)" }}>
              Adicionar medicamento
            </button>
          </div>

          {itens.length > 0 && (
            <ul className="mt-3 space-y-1">
              {itens.map((it, i) => (
                <li key={i} className="flex items-center justify-between rounded-lg bg-mint px-3 py-2 text-[13px]">
                  <span className="text-text">{it.nome}{it.consumo_diario ? <span className="text-dim"> · {it.consumo_diario}/dia</span> : null}</span>
                  <button onClick={() => setItens((a) => a.filter((_, j) => j !== i))} className="text-[11.5px] font-semibold text-danger">remover</button>
                </li>
              ))}
            </ul>
          )}

          <button onClick={salvar} className="mt-3 w-full rounded-lg bg-accent py-2.5 text-[13px] font-bold text-white transition hover:brightness-105">
            Salvar receita
          </button>
        </div>
      )}

      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Receitas ativas</div>
      {receitas.length === 0 ? (
        <p className="rounded-[16px] border border-border bg-panel p-4 text-[12.5px] text-dim shadow-token">Nenhuma receita.</p>
      ) : (
        <div className="space-y-3">
          {receitas.map((r) => (
            <div key={r.recId} className="overflow-hidden rounded-[16px] border border-border bg-panel shadow-token">
              <div className="flex items-center gap-3 border-b border-hair p-3.5">
                <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-mint text-accent">
                  <ClipboardList size={20} strokeWidth={1.7} />
                </span>
                <div className="flex-1">
                  <div className="text-[13.5px] font-bold text-text">Receita #{r.recId}</div>
                  <div className="mono text-[11px] text-faint">{r.recData}{r.recPermanente ? " · contínua" : ""}</div>
                </div>
                <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVA</Badge>
              </div>
              <div className="px-3.5 py-2">
                {r.itens.map((it) => (
                  <div key={it.rciId} className="flex items-baseline justify-between py-1.5">
                    <span className="text-[13px] font-semibold text-text">{prodPorId[it.rciProdutoId] || `Produto ${it.rciProdutoId}`}</span>
                    <span className="mono text-[11.5px] text-dim">
                      {[it.rciDose, it.rciFrequencia, it.rciConsumoDiario ? `${it.rciConsumoDiario}/dia` : null].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
