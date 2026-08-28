import { useRef, useState } from "react";
import { CheckCircle2, FileUp } from "lucide-react";
import api from "../../api/client.js";
import { Card, PageHeader } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";

export default function ImportarXML() {
  const [arrastando, setArrastando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resumo, setResumo] = useState(null);
  const inputRef = useRef(null);
  const toast = useToast();

  async function enviar(arquivo) {
    if (!arquivo) return;
    setResumo(null);
    setEnviando(true);
    const form = new FormData();
    form.append("arquivo", arquivo);
    try {
      const { data } = await api.post("/nfe/importar", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResumo(data);
      toast.success("NF-e importada.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao importar o XML.");
    } finally {
      setEnviando(false);
    }
  }

  function aoSoltar(e) {
    e.preventDefault();
    setArrastando(false);
    enviar(e.dataTransfer.files?.[0]);
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Entrada com XML" subtitle="Importação automática de NF-e para o estoque da Farmácia" />

      {!resumo ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={aoSoltar}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-[11px] border-2 border-dashed p-12 text-center transition ${
            arrastando ? "border-accent bg-[var(--mint)]" : "border-border bg-panel"
          }`}
        >
          <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl"
                style={{ color: "var(--accent)", background: "color-mix(in srgb, var(--accent) 13%, transparent)" }}>
            <FileUp size={26} strokeWidth={1.8} />
          </span>
          <p className="text-[14px] font-semibold text-text">
            {enviando ? "Importando…" : "Arraste o XML aqui ou clique para selecionar"}
          </p>
          <p className="mt-1 text-[12px] text-faint">Arquivo .xml da nota fiscal eletrônica</p>
          <input ref={inputRef} type="file" accept=".xml,text/xml,application/xml" className="hidden"
                 onChange={(e) => enviar(e.target.files?.[0])} />
        </div>
      ) : (
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full"
                  style={{ color: "var(--ok)", background: "color-mix(in srgb, var(--ok) 14%, transparent)" }}>
              <CheckCircle2 size={22} strokeWidth={1.8} />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-text">
                Nota {resumo.nota_numero || "—"}
              </h2>
              <p className="text-[12.5px] text-dim">{resumo.fornecedor || "fornecedor não identificado"}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Mini rotulo="Produtos criados" valor={resumo.produtos_criados} />
            <Mini rotulo="Lotes criados" valor={resumo.lotes_criados} />
            <Mini rotulo="Entradas lançadas" valor={resumo.entradas_lancadas} />
          </div>

          {resumo.itens_pendentes?.length > 0 && (
            <div className="mt-4 rounded-lg border border-warn bg-warn-bg p-3 text-[12.5px] text-warn">
              <p className="font-semibold">Itens pendentes (sem lote/validade no XML):</p>
              <ul className="mt-1 list-disc pl-5">
                {resumo.itens_pendentes.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          )}

          <button onClick={() => setResumo(null)}
                  className="mt-4 inline-flex h-[34px] items-center rounded-[7px] bg-accent px-4 text-xs font-semibold text-white transition hover:brightness-105">
            Nova entrada
          </button>
        </Card>
      )}
    </div>
  );
}

function Mini({ rotulo, valor }) {
  return (
    <div className="rounded-[10px] border border-hair bg-panel2 p-3 text-center">
      <p className="num text-2xl font-extrabold text-accent">{valor}</p>
      <p className="text-[11px] text-dim">{rotulo}</p>
    </div>
  );
}
