import { useEffect, useState } from "react";
import api from "../../api/client.js";
import ScannerModal from "../../components/ScannerModal.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";

export default function AdministrarMedicamento() {
  const { paciente } = usePaciente();
  const [produtos, setProdutos] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [selecionado, setSelecionado] = useState(null); // {proId, proNome}
  const [quantidade, setQuantidade] = useState(1);
  const [scannerAberto, setScannerAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    const [p, h] = await Promise.all([
      api.get("/produtos"),
      api.get(`/pacientes/${paciente.pacId}/administracoes`),
    ]);
    setProdutos(p.data);
    setHistorico(h.data);
  }
  useEffect(() => {
    carregar().catch(() => setErro("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function bipou(ean) {
    setScannerAberto(false);
    setErro("");
    try {
      const { data } = await api.get(`/produtos/por-ean/${ean}`);
      setSelecionado({ proId: data.proId, proNome: data.proNome });
    } catch {
      setErro(`Nenhum produto com o código ${ean}.`);
    }
  }

  async function confirmar() {
    if (!selecionado) return;
    setErro(""); setOk(""); setSalvando(true);
    try {
      await api.post("/requisicoes/administracao", {
        paciente_id: paciente.pacId,
        produto_id: selecionado.proId,
        quantidade: Number(quantidade),
      });
      setOk(`Administração de ${selecionado.proNome} registrada.`);
      setSelecionado(null);
      setQuantidade(1);
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Não foi possível registrar (estoque insuficiente?).");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-5">
      {scannerAberto && <ScannerModal onDetected={bipou} onClose={() => setScannerAberto(false)} />}

      <h1 className="text-xl font-bold text-gray-800">Administrar medicamento</h1>
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}
      {ok && <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{ok}</div>}

      {/* Registro */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <button
          onClick={() => setScannerAberto(true)}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-3 font-semibold text-white"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
            <path d="M3 12h18" />
          </svg>
          Bipar medicamento
        </button>

        <p className="mb-1 text-center text-xs text-gray-400">ou selecione manualmente</p>
        <select
          value={selecionado?.proId || ""}
          onChange={(e) => {
            const p = produtos.find((x) => x.proId === Number(e.target.value));
            setSelecionado(p ? { proId: p.proId, proNome: p.proNome } : null);
          }}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">Medicamento…</option>
          {produtos.map((p) => <option key={p.proId} value={p.proId}>{p.proNome}</option>)}
        </select>

        {selecionado && (
          <div className="mt-3 rounded-lg bg-brand-50 p-3">
            <p className="font-semibold text-brand-800">{selecionado.proNome}</p>
            <div className="mt-2 flex items-center gap-3">
              <label className="text-sm text-gray-600">Quantidade:</label>
              <input
                type="number" min="1" value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className="w-20 rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              onClick={confirmar} disabled={salvando}
              className="mt-3 w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {salvando ? "Registrando…" : "Confirmar administração"}
            </button>
          </div>
        )}
      </div>

      {/* Histórico */}
      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase text-gray-500">Histórico do paciente</h2>
        {historico.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
            Nenhuma administração registrada.
          </p>
        ) : (
          <ul className="space-y-2">
            {historico.map((h) => (
              <li key={h.movId} className="flex items-center justify-between rounded-xl bg-white p-3 text-sm shadow-sm">
                <div>
                  <p className="font-medium text-gray-800">{h.produtoNome}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(h.dataHora).toLocaleString("pt-BR")} · {h.usuario}
                  </p>
                </div>
                <span className="font-semibold text-gray-700">{h.quantidade}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
