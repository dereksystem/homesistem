import { useEffect, useState } from "react";
import { Pill, ScanLine } from "lucide-react";
import api from "../../api/client.js";
import ScannerModal from "../../components/ScannerModal.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";

export default function AdministrarMedicamento() {
  const { paciente } = usePaciente();
  const [produtos, setProdutos] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [selecionado, setSelecionado] = useState(null);
  const [quantidade, setQuantidade] = useState(1);
  const [scannerAberto, setScannerAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  async function carregar() {
    const [p, h] = await Promise.all([
      api.get("/produtos"),
      api.get(`/pacientes/${paciente.pacId}/administracoes`),
    ]);
    setProdutos(p.data);
    setHistorico(h.data);
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function bipou(ean) {
    setScannerAberto(false);
    try {
      const { data } = await api.get(`/produtos/por-ean/${ean}`);
      setSelecionado({ proId: data.proId, proNome: data.proNome });
    } catch {
      toast.error(`Nenhum produto com o código ${ean}.`);
    }
  }

  async function confirmar() {
    if (!selecionado) return;
    setSalvando(true);
    try {
      await api.post("/requisicoes/administracao", {
        paciente_id: paciente.pacId,
        produto_id: selecionado.proId,
        quantidade: Number(quantidade),
      });
      toast.success(`Administração de ${selecionado.proNome} registrada.`);
      setSelecionado(null);
      setQuantidade(1);
      await carregar();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível registrar (estoque insuficiente?).");
    } finally {
      setSalvando(false);
    }
  }

  const campo = "h-10 w-full rounded-lg border border-border bg-panel px-3 text-[13px] text-text outline-none focus:border-accent";

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      {scannerAberto && <ScannerModal onDetected={bipou} onClose={() => setScannerAberto(false)} />}

      <div className="rounded-[16px] border border-border bg-panel p-4 shadow-token">
        <button onClick={() => setScannerAberto(true)}
                className="mb-3 flex w-full items-center justify-center gap-2 rounded-[12px] bg-accent py-3 text-[14px] font-bold text-white transition hover:brightness-105">
          <ScanLine size={20} strokeWidth={2} /> Bipar medicamento
        </button>

        <p className="mb-2 text-center text-[11px] text-faint">ou selecione manualmente</p>
        <select value={selecionado?.proId || ""}
                onChange={(e) => {
                  const p = produtos.find((x) => x.proId === Number(e.target.value));
                  setSelecionado(p ? { proId: p.proId, proNome: p.proNome } : null);
                }}
                className={campo}>
          <option value="">Medicamento…</option>
          {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
        </select>

        {selecionado && (
          <div className="mt-3 rounded-[12px] bg-mint p-3">
            <p className="text-[14px] font-bold text-accent">{selecionado.proNome}</p>
            <div className="mt-2 flex items-center gap-3">
              <label className="text-[12.5px] text-dim">Quantidade:</label>
              <input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)}
                     className="h-9 w-20 rounded-lg border border-border bg-panel px-3 text-[13px] text-text outline-none focus:border-accent" />
            </div>
            <button onClick={confirmar} disabled={salvando}
                    className="mt-3 w-full rounded-lg bg-accent py-2.5 text-[13px] font-bold text-white transition hover:brightness-105 disabled:opacity-60">
              {salvando ? "Registrando…" : "Confirmar administração"}
            </button>
          </div>
        )}
      </div>

      <h2 className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Histórico do paciente</h2>
      {historico.length === 0 ? (
        <p className="rounded-[16px] border border-border bg-panel p-4 text-[12.5px] text-dim shadow-token">
          Nenhuma administração registrada.
        </p>
      ) : (
        <ul className="space-y-2">
          {historico.map((h) => (
            <li key={h.movId} className="flex items-center gap-3 rounded-[14px] border border-border bg-panel p-3 shadow-token">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-mint text-accent">
                <Pill size={17} strokeWidth={1.7} />
              </span>
              <div className="flex-1">
                <p className="text-[13px] font-semibold text-text">{h.produtoNome}</p>
                <p className="mono text-[11px] text-faint">{new Date(h.dataHora).toLocaleString("pt-BR")} · {h.usuario}</p>
              </div>
              <span className="num text-[14px] font-bold text-text">{h.quantidade}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
