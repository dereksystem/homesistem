import { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import api from "../api/client.js";

const FORMATOS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
];

const ID_LEITOR = "leitor-qr";

export default function Scanner() {
  const [estado, setEstado] = useState("idle"); // idle|scanning|buscando|ok|naoencontrado|erro
  const [mensagem, setMensagem] = useState("");
  const [produto, setProduto] = useState(null);
  const [lotes, setLotes] = useState([]);
  const [eanManual, setEanManual] = useState("");
  const scannerRef = useRef(null);

  // Garante que a câmera seja desligada ao sair da tela.
  useEffect(() => () => pararCamera(), []);

  async function pararCamera() {
    const s = scannerRef.current;
    if (s && s.isScanning) {
      try {
        await s.stop();
      } catch {
        /* ignora */
      }
    }
  }

  async function iniciarCamera() {
    setProduto(null);
    setLotes([]);
    setMensagem("");
    setEstado("scanning");
    try {
      const scanner = new Html5Qrcode(ID_LEITOR, { formatsToSupport: FORMATOS, verbose: false });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 260, height: 160 } },
        (texto) => {
          // Lê uma vez e para, para não disparar várias buscas.
          pararCamera().then(() => buscarPorEan(texto));
        },
        () => {}
      );
    } catch (e) {
      setEstado("erro");
      setMensagem(
        "Não foi possível acessar a câmera. Verifique a permissão ou use a busca manual abaixo."
      );
    }
  }

  async function buscarPorEan(ean) {
    setEstado("buscando");
    try {
      const { data } = await api.get(`/produtos/por-ean/${ean}`);
      setProduto(data);
      // Busca os lotes para mostrar validade (ordenados por validade no backend).
      const lotesResp = await api.get("/lotes", { params: { produto_id: data.proId } });
      setLotes(lotesResp.data);
      setEstado("ok");
    } catch (err) {
      if (err.response?.status === 404) {
        setEstado("naoencontrado");
        setMensagem(`Nenhum produto cadastrado com o código ${ean}.`);
      } else {
        setEstado("erro");
        setMensagem("Erro ao consultar o produto. Tente novamente.");
      }
    }
  }

  function buscarManual(e) {
    e.preventDefault();
    if (eanManual.trim()) buscarPorEan(eanManual.trim());
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-gray-800">Scanner</h2>

      {/* Área da câmera */}
      <div className="overflow-hidden rounded-2xl bg-black">
        <div id={ID_LEITOR} className="min-h-[220px] w-full" />
      </div>

      {estado !== "scanning" && (
        <button
          onClick={iniciarCamera}
          className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white hover:bg-brand-700"
        >
          {estado === "idle" ? "Ativar câmera" : "Bipar outro"}
        </button>
      )}

      {estado === "scanning" && (
        <button
          onClick={() => pararCamera().then(() => setEstado("idle"))}
          className="w-full rounded-lg border border-gray-300 bg-white py-2.5 font-semibold text-gray-700"
        >
          Parar câmera
        </button>
      )}

      {/* Busca manual (fallback / desktop) */}
      <form onSubmit={buscarManual} className="flex gap-2">
        <input
          value={eanManual}
          onChange={(e) => setEanManual(e.target.value)}
          inputMode="numeric"
          placeholder="Digitar código de barras"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-brand-500"
        />
        <button className="rounded-lg bg-gray-800 px-4 font-semibold text-white">Buscar</button>
      </form>

      {/* Estados de resultado */}
      {estado === "buscando" && <p className="text-center text-gray-500">Consultando…</p>}

      {(estado === "naoencontrado" || estado === "erro") && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{mensagem}</div>
      )}

      {estado === "ok" && produto && <ResultadoProduto produto={produto} lotes={lotes} />}
    </div>
  );
}

function ResultadoProduto({ produto, lotes }) {
  const hoje = new Date();
  return (
    <div className="rounded-2xl bg-white p-4 shadow">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <p className="text-lg font-bold text-gray-800">{produto.proNome}</p>
          <p className="text-xs text-gray-500">
            EAN {produto.proEan || "—"} · {produto.proTipo}
          </p>
        </div>
        <span className="rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700">
          ✓ Encontrado
        </span>
      </div>

      <p className="mb-2 text-sm font-semibold text-gray-700">Lotes e validade</p>
      {lotes.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhum lote cadastrado.</p>
      ) : (
        <ul className="space-y-2">
          {lotes.map((lote, i) => {
            const validade = new Date(lote.lotValidade + "T00:00:00");
            const dias = Math.ceil((validade - hoje) / 86400000);
            const vencido = dias < 0;
            const proximo = dias >= 0 && dias <= 30;
            return (
              <li
                key={lote.lotId}
                className={`flex items-center justify-between rounded-lg border p-2 text-sm ${
                  vencido
                    ? "border-red-200 bg-red-50"
                    : proximo
                    ? "border-amber-200 bg-amber-50"
                    : "border-gray-200"
                }`}
              >
                <span className="font-medium text-gray-800">
                  {lote.lotNumero}
                  {i === 0 && (
                    <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                      FEFO
                    </span>
                  )}
                </span>
                <span
                  className={
                    vencido ? "text-red-600" : proximo ? "text-amber-700" : "text-gray-500"
                  }
                >
                  {validade.toLocaleDateString("pt-BR")}
                  {vencido ? " (vencido)" : proximo ? ` (${dias}d)` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
