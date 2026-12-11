import { useEffect, useState } from "react";
import { PackageX } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useToast } from "../../components/Toast.jsx";
import { Btn, EmptyState, PageHeader, SkeletonList } from "../../components/ui.jsx";

const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");

export default function RetirarVencidos() {
  const { paciente } = usePaciente();
  const [itens, setItens] = useState([]);
  const [marcados, setMarcados] = useState({});   // loteId -> quantidade a retirar
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();

  async function carregar() {
    setCarregando(true);
    try {
      const r = await api.get(`/pacientes/${paciente.pacId}/vencidos`);
      setItens(r.data.itens || []);
      setMarcados({});
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar os vencidos."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alternar(item) {
    setMarcados((atual) => {
      const copia = { ...atual };
      if (copia[item.loteId] !== undefined) delete copia[item.loteId];
      else copia[item.loteId] = item.quantidade;   // começa com o saldo inteiro
      return copia;
    });
  }

  function mudarQuantidade(item, valor) {
    // Nunca deixa passar do saldo da casa nem cair abaixo de zero (ex.: "-5" digitado).
    const q = Math.max(0, Math.min(Number(valor) || 0, item.quantidade));
    setMarcados((atual) => ({ ...atual, [item.loteId]: q }));
  }

  // Quantos itens marcados realmente têm quantidade > 0 — é isso que vai na requisição,
  // então é isso (e não a mera existência de chaves em `marcados`) que deve controlar o botão.
  const selecionaveis = Object.values(marcados).filter((q) => q > 0).length;

  async function confirmar() {
    const selecionados = Object.entries(marcados)
      .map(([loteId, quantidade]) => ({ lote_id: Number(loteId), quantidade }))
      .filter((i) => i.quantidade > 0);
    if (!selecionados.length) return toast.error("Marque ao menos um item.");
    setSalvando(true);
    try {
      await api.post(`/pacientes/${paciente.pacId}/vencidos/retirar`, { itens: selecionados });
      toast.success("Retirada confirmada. Os itens saíram do estoque da casa.");
      await carregar();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Não foi possível confirmar a retirada.");
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) return <SkeletonList rows={4} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Retirar vencidos"
        subtitle="Separe fisicamente os itens antes de confirmar."
      />

      {itens.length === 0 ? (
        <EmptyState
          Icone={PackageX}
          titulo="Nenhum medicamento vencido"
          descricao="Não há itens vencidos no estoque desta casa."
        />
      ) : (
        <>
          <p className="text-sm text-dim">
            Ao confirmar, os itens marcados saem do estoque da casa e vão para a quarentena
            da farmácia, com registro de quem retirou e quando.
          </p>

          <ul className="space-y-2">
            {itens.map((i) => {
              const marcado = marcados[i.loteId] !== undefined;
              return (
                <li key={i.loteId} className="rounded-lg border border-dim/30 bg-panel p-3">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" checked={marcado} onChange={() => alternar(i)}
                           className="mt-1" />
                    <span className="flex-1">
                      <span className="block font-semibold text-text">{i.produtoNome}</span>
                      <span className="block text-sm text-dim">
                        Lote {i.loteNumero} · venceu em {fmt(i.validade)} · há {i.diasVencido} dia(s)
                      </span>
                      <span className="block text-sm text-dim">Na casa: {i.quantidade}</span>
                    </span>
                  </label>
                  {marcado && (
                    <div className="mt-2 flex items-center gap-2 pl-7">
                      <span className="text-sm text-dim">Retirar:</span>
                      <input
                        type="number" min="0" max={i.quantidade} step="any"
                        value={marcados[i.loteId]}
                        onChange={(e) => mudarQuantidade(i, e.target.value)}
                        className="w-28 rounded border border-dim/40 bg-bg px-2 py-1"
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <Btn onClick={confirmar} disabled={salvando || !selecionaveis}>
            {salvando ? "Confirmando..." : "Confirmar retirada"}
          </Btn>
        </>
      )}
    </div>
  );
}
