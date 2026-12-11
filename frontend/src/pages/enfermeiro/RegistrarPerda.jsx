import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";

const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");

export default function RegistrarPerda() {
  const { paciente } = usePaciente();
  const [itens, setItens] = useState([]);   // estoque na casa
  const [perdas, setPerdas] = useState([]);
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  async function carregar() {
    const [est, per] = await Promise.all([
      api.get(`/pacientes/${paciente.pacId}/estoque`),
      api.get(`/pacientes/${paciente.pacId}/perdas`),
    ]);
    setItens(est.data.itens || []);
    setPerdas(per.data);
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function registrar() {
    if (!produtoId) return toast.error("Selecione o medicamento.");
    const q = Number(quantidade);
    if (!q || q <= 0) return toast.error("Informe a dosagem da perda.");
    setSalvando(true);
    try {
      await api.post(`/pacientes/${paciente.pacId}/perdas`, {
        produto_id: Number(produtoId),
        quantidade: q,
        motivo: motivo || null,
      });
      setProdutoId(""); setQuantidade(""); setMotivo("");
      toast.success("Perda registrada e baixada do estoque.");
      await carregar();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível registrar a perda.");
    } finally {
      setSalvando(false);
    }
  }

  const campo = "h-10 w-full rounded-lg border border-border bg-panel px-3 text-[13px] text-text outline-none focus:border-accent";

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      <div className="rounded-[16px] border border-border bg-panel p-4 shadow-token">
        <div className="mb-3 flex items-center gap-2 text-[13.5px] font-bold text-text">
          <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-warn-bg text-warn">
            <AlertTriangle size={18} strokeWidth={1.8} />
          </span>
          Registrar perda de dosagem
        </div>

        <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Medicamento</label>
        <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)} className={campo}>
          <option value="">Selecione…</option>
          {itens.map((i) => (
            <option key={i.produtoId} value={i.produtoId}>{i.produtoNome} (saldo {i.total})</option>
          ))}
        </select>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Dosagem perdida</label>
            <input type="number" min="0" step="0.001" value={quantidade}
                   onChange={(e) => setQuantidade(e.target.value)} placeholder="qtd" className={campo} />
          </div>
        </div>

        <label className="mb-1 mt-3 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Motivo (opcional)</label>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="ex.: frasco quebrou" className={campo} />

        <button onClick={registrar} disabled={salvando}
                className="mt-4 w-full rounded-lg bg-accent py-2.5 text-[13px] font-bold text-white transition hover:brightness-105 disabled:opacity-60">
          {salvando ? "Registrando…" : "Registrar perda"}
        </button>
      </div>

      <h2 className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Perdas registradas</h2>
      {perdas.length === 0 ? (
        <p className="rounded-[16px] border border-border bg-panel p-4 text-[12.5px] text-dim shadow-token">Nenhuma perda registrada.</p>
      ) : (
        <ul className="space-y-2">
          {perdas.map((p) => (
            <li key={p.perId} className="flex items-center gap-3 rounded-[14px] border border-border bg-panel p-3 shadow-token">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-warn-bg text-warn">
                <AlertTriangle size={16} strokeWidth={1.8} />
              </span>
              <div className="flex-1">
                <p className="text-[13px] font-semibold text-text">{p.produtoNome}</p>
                <p className="text-[11px] text-faint">{p.motivo || "sem motivo"} · {fmt(p.data)}</p>
              </div>
              <span className="num text-[14px] font-bold text-warn">{p.quantidade}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
