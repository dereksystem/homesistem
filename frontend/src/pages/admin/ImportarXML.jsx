import { useRef, useState } from "react";
import api from "../../api/client.js";

export default function ImportarXML() {
  const [arrastando, setArrastando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resumo, setResumo] = useState(null);
  const [erro, setErro] = useState("");
  const inputRef = useRef(null);

  async function enviar(arquivo) {
    if (!arquivo) return;
    setErro("");
    setResumo(null);
    setEnviando(true);
    const form = new FormData();
    form.append("arquivo", arquivo);
    try {
      const { data } = await api.post("/nfe/importar", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResumo(data);
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao importar o XML.");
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
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Importar NF-e (XML)</h1>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={aoSoltar}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
          arrastando ? "border-brand-500 bg-brand-50" : "border-gray-300 bg-white"
        }`}
      >
        <p className="font-medium text-gray-700">
          {enviando ? "Importando…" : "Arraste o XML aqui ou clique para selecionar"}
        </p>
        <p className="mt-1 text-sm text-gray-400">Arquivo .xml da nota fiscal eletrônica</p>
        <input
          ref={inputRef}
          type="file"
          accept=".xml,text/xml,application/xml"
          className="hidden"
          onChange={(e) => enviar(e.target.files?.[0])}
        />
      </div>

      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</div>}

      {resumo && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-gray-800">
            Nota {resumo.nota_numero || "—"} · {resumo.fornecedor || "fornecedor não identificado"}
          </h2>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Mini rotulo="Produtos criados" valor={resumo.produtos_criados} />
            <Mini rotulo="Lotes criados" valor={resumo.lotes_criados} />
            <Mini rotulo="Entradas lançadas" valor={resumo.entradas_lancadas} />
          </div>
          {resumo.itens_pendentes?.length > 0 && (
            <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              <p className="font-semibold">Itens pendentes (sem lote/validade no XML):</p>
              <ul className="mt-1 list-disc pl-5">
                {resumo.itens_pendentes.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Mini({ rotulo, valor }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <p className="text-2xl font-bold text-brand-600">{valor}</p>
      <p className="text-xs text-gray-500">{rotulo}</p>
    </div>
  );
}
