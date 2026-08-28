import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Boxes } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { Badge } from "../../components/ui.jsx";

const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString("pt-BR");

export default function EstoquePaciente() {
  const { paciente } = usePaciente();
  const [estoque, setEstoque] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get(`/pacientes/${paciente.pacId}/estoque`)
      .then((r) => setEstoque(r.data))
      .catch(() => setErro("Não foi possível carregar o estoque."));
  }, [paciente.pacId]);

  if (erro) return <div className="m-3.5 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{erro}</div>;
  if (!estoque) return <p className="p-4 text-[12.5px] text-dim">Carregando…</p>;

  const abaixo = estoque.itens.filter((i) => i.abaixo).length;

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      <div className="mb-3.5 flex items-center gap-3">
        <span className="grid h-[38px] w-[38px] place-items-center rounded-[12px] bg-mint text-accent">
          <Boxes size={20} strokeWidth={1.7} />
        </span>
        <div>
          <div className="text-base font-extrabold text-text">Estoque do paciente</div>
          <div className="text-[12px] text-dim">{paciente.pacNome} · {estoque.itens.length} itens na casa</div>
        </div>
      </div>

      {abaixo > 0 && (
        <Link to="/pedidos/novo"
              className="mb-3 flex items-center justify-between rounded-[12px] border border-warn bg-warn-bg p-3 text-[12.5px] text-warn">
          <span className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={15} strokeWidth={1.9} /> {abaixo} item(ns) abaixo do mínimo
          </span>
          <span className="font-bold underline">Pedir reposição</span>
        </Link>
      )}

      {estoque.itens.length === 0 ? (
        <div className="rounded-[16px] border border-border bg-panel p-6 text-center text-[12.5px] text-dim shadow-token">
          Nenhum medicamento no estoque.
        </div>
      ) : (
        <div className="space-y-2.5">
          {estoque.itens.map((it) => (
            <div key={it.produtoId} className="rounded-[16px] border border-border bg-panel p-3.5 shadow-token"
                 style={it.abaixo ? { borderColor: "var(--warn)" } : undefined}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[14px] font-bold text-text">{it.produtoNome}</p>
                  {it.minimoSugerido != null && (
                    <p className="text-[11.5px] text-faint">mínimo sugerido: {it.minimoSugerido}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="num text-[18px] font-extrabold" style={{ color: it.abaixo ? "var(--warn)" : "var(--text)" }}>
                    {it.total}
                  </p>
                  {it.abaixo && <Badge cor="var(--warn)" bg="var(--warn-bg)">REPOR</Badge>}
                </div>
              </div>

              {it.lotes.length > 0 && (
                <ul className="mt-2.5 space-y-1 border-t border-hair pt-2.5">
                  {it.lotes.map((l, idx) => {
                    const vencido = l.diasParaVencer < 0;
                    const proximo = l.diasParaVencer >= 0 && l.diasParaVencer <= 30;
                    const cor = vencido ? "var(--danger)" : proximo ? "var(--warn)" : "var(--faint)";
                    return (
                      <li key={idx} className="flex justify-between text-[11.5px]">
                        <span className="mono text-dim">Lote {l.loteNumero} · {l.quantidade}</span>
                        <span className="mono" style={{ color: cor }}>
                          {fmt(l.validade)}{vencido ? " (vencido)" : proximo ? ` (${l.diasParaVencer}d)` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
