import { useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { Card, PageHeader } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";
import { OPCOES_REFRESH, getIntervaloPainel, setIntervaloPainel } from "../../../painelConfig.js";

export default function ConfigPainel() {
  const [intervalo, setIntervalo] = useState(getIntervaloPainel);
  const toast = useToast();

  function escolher(valor) {
    setIntervalo(valor);
    setIntervaloPainel(valor);
    toast.success("Preferência salva.");
  }

  return (
    <div>
      <PageHeader title="Painel" subtitle="Preferências do Monitor de Requisições" />

      <Card className="p-4">
        <div className="mb-1 flex items-center gap-2 text-[13.5px] font-bold text-text">
          <RefreshCw size={16} strokeWidth={2} className="text-accent" /> Atualização automática
        </div>
        <p className="mb-3 text-[12.5px] text-dim">
          Com que frequência o Painel busca novas requisições e mudanças de status.
          Vale para este dispositivo (ideal para o monitor da farmácia).
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OPCOES_REFRESH.map((o) => {
            const ativo = o.valor === intervalo;
            return (
              <button
                key={o.valor}
                onClick={() => escolher(o.valor)}
                className={`flex items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-left transition ${
                  ativo ? "border-accent bg-mint" : "border-border bg-panel hover:bg-panel2"
                }`}
              >
                <span>
                  <span className={`block text-[13px] font-semibold ${ativo ? "text-accent" : "text-text"}`}>{o.rotulo}</span>
                  {o.ajuda && <span className="block text-[11px] text-faint">{o.ajuda}</span>}
                </span>
                {ativo && <Check size={17} strokeWidth={2.4} className="flex-none text-accent" />}
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
