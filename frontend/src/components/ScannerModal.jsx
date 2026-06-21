import { useEffect, useRef } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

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
export default function ScannerModal({ onDetected, onClose }) {
  const scannerRef = useRef(null);
  const lidoRef = useRef(false);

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
      .catch(() => onClose());
    return () => {
      pararCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cancelar() {
    pararCamera().then(onClose);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4">
      <p className="mb-3 text-center font-semibold text-white">Aponte para o código de barras</p>
      <div className="overflow-hidden rounded-2xl bg-black">
        <div id="modal-leitor" className="min-h-[260px] w-full" />
      </div>
      <button
        onClick={cancelar}
        className="mt-4 w-full rounded-lg bg-white py-2.5 font-semibold text-gray-800"
      >
        Cancelar
      </button>
    </div>
  );
}
