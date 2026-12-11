import { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { AlertTriangle, ScanLine, X } from "lucide-react";

const FORMATOS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
];

/**
 * Modal de leitura de código de barras. Chama `onDetected(ean)` uma única vez e
 * para a câmera; `onClose()` ao cancelar ou em caso de falha de câmera.
 */
// Traduz a falha de inicialização da câmera numa mensagem clara para o usuário.
function mensagemErro(err) {
  // Câmera exige contexto seguro (https:// ou localhost). É a causa nº 1 na rede local por IP.
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "A câmera exige uma conexão segura (HTTPS). Acesse o sistema por https:// (ou pelo próprio aparelho em localhost) para usar o leitor.";
  }
  const nome = err?.name || "";
  if (nome === "NotAllowedError" || /permission/i.test(String(err))) {
    return "Permissão de câmera negada. Habilite o acesso à câmera para este site nas configurações do navegador e tente de novo.";
  }
  if (nome === "NotFoundError" || nome === "OverconstrainedError") {
    return "Nenhuma câmera traseira foi encontrada neste dispositivo.";
  }
  if (nome === "NotReadableError") {
    return "A câmera já está em uso por outro aplicativo. Feche-o e tente novamente.";
  }
  return "Não foi possível abrir a câmera. " + (err?.message || "Tente novamente.");
}

export default function ScannerModal({ onDetected, onClose }) {
  const scannerRef = useRef(null);
  const lidoRef = useRef(false);
  const [erro, setErro] = useState("");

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

  useEffect(() => {
    // Falha cedo, com mensagem, se o contexto não for seguro (câmera bloqueada pelo navegador).
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setErro(mensagemErro(null));
      return;
    }
    const scanner = new Html5Qrcode("modal-leitor", { formatsToSupport: FORMATOS, verbose: false });
    scannerRef.current = scanner;
    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 150 } },
        (texto) => {
          if (lidoRef.current) return;
          lidoRef.current = true;
          pararCamera().then(() => onDetected(texto));
        },
        () => {}
      )
      .catch((err) => setErro(mensagemErro(err)));
    return () => {
      pararCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cancelar() {
    pararCamera().then(onClose);
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col p-4 animate-[fadein_.2s_ease]"
         style={{ background: "rgba(8, 18, 14, 0.92)" }}>
      {/* Cabeçalho */}
      <div className="flex items-center justify-between text-white">
        <span className="flex items-center gap-2 text-[15px] font-bold">
          <ScanLine size={18} strokeWidth={2} /> Leitor de código
        </span>
        <button onClick={cancelar} aria-label="Fechar"
                className="grid h-9 w-9 place-items-center rounded-[11px] text-white/90 transition hover:bg-white/10">
          <X size={18} strokeWidth={2} />
        </button>
      </div>

      <p className="mt-1 text-center text-[12.5px] text-white/70">
        {erro ? "Não foi possível iniciar o leitor" : "Aponte a câmera para o código de barras"}
      </p>

      {/* Área da câmera com moldura (ou mensagem de erro) */}
      <div className="relative mt-4 flex-1">
        <div className="relative h-full overflow-hidden rounded-[22px] bg-black"
             style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)" }}>
          {erro ? (
            <div className="grid h-full min-h-[260px] place-items-center p-6 text-center">
              <div className="max-w-[320px]">
                <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-white/10 text-warn">
                  <AlertTriangle size={24} strokeWidth={2} />
                </span>
                <p className="text-[13.5px] leading-relaxed text-white/90">{erro}</p>
              </div>
            </div>
          ) : (
            <>
              <div id="modal-leitor" className="h-full min-h-[260px] w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
              {/* Moldura de mira */}
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="relative h-[150px] w-[250px] rounded-[14px]"
                     style={{ boxShadow: "0 0 0 100vmax rgba(8,18,14,.55)" }}>
                  <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-[14px] border-l-[3px] border-t-[3px]" style={{ borderColor: "var(--accent)" }} />
                  <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-[14px] border-r-[3px] border-t-[3px]" style={{ borderColor: "var(--accent)" }} />
                  <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-[14px] border-b-[3px] border-l-[3px]" style={{ borderColor: "var(--accent)" }} />
                  <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-[14px] border-b-[3px] border-r-[3px]" style={{ borderColor: "var(--accent)" }} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <button onClick={cancelar}
              className="mt-4 w-full rounded-[12px] bg-white/12 py-3 text-[14px] font-bold text-white backdrop-blur transition hover:bg-white/20">
        Cancelar
      </button>
    </div>
  );
}
