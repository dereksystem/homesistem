import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AlertTriangle, Check, Info, X } from "lucide-react";

// Sistema de toast unificado: `const toast = useToast(); toast.success("...")`.
const ToastContext = createContext(null);

let _seq = 0;

const ESTILO = {
  ok: { cor: "var(--ok)", bg: "color-mix(in srgb, var(--ok) 12%, transparent)", Icone: Check },
  erro: { cor: "var(--danger)", bg: "var(--danger-bg)", Icone: AlertTriangle },
  info: { cor: "var(--accent)", bg: "var(--mint)", Icone: Info },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const remover = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const mostrar = useCallback((tipo, msg, ms) => {
    const id = ++_seq;
    setToasts((t) => [...t, { id, tipo, msg }]);
    if (ms !== 0) setTimeout(() => remover(id), ms || (tipo === "erro" ? 5000 : 3600));
    return id;
  }, [remover]);

  const api = useMemo(() => ({
    success: (m, ms) => mostrar("ok", m, ms),
    error: (m, ms) => mostrar("erro", m, ms),
    info: (m, ms) => mostrar("info", m, ms),
  }), [mostrar]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Região viva: o container existe sempre no DOM (mesmo vazio) para que o
          leitor de tela anuncie os toasts inseridos depois. "polite" não
          interrompe a leitura em andamento — adequado porque o usuário acabou
          de agir e está olhando a tela. */}
      <div role="status" aria-live="polite" aria-atomic="false"
           className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-[min(420px,92vw)] -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => {
          const e = ESTILO[t.tipo] || ESTILO.info;
          return (
            <div key={t.id}
                 className="pointer-events-auto flex w-full animate-toastin items-center gap-2.5 rounded-[11px] border border-border bg-panel px-3.5 py-2.5 shadow-win">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-lg" style={{ color: e.cor, background: e.bg }}>
                <e.Icone size={16} strokeWidth={2.1} />
              </span>
              <span className="flex-1 text-[12.5px] font-medium text-text">{t.msg}</span>
              <button onClick={() => remover(t.id)} aria-label="Fechar aviso"
                      className="rounded text-faint transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa estar dentro de <ToastProvider>.");
  return ctx;
}
