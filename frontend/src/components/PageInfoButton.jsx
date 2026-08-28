import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Info, X } from "lucide-react";
import { infoForPath } from "../pageInfo.js";

// Botão ⓘ com um resumo do que a tela faz. As descrições ficam em pageInfo.js.
export default function PageInfoButton({ area = "admin", big = false }) {
  const { pathname } = useLocation();
  const info = infoForPath(area, pathname);
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => ref.current && !ref.current.contains(e.target) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  if (!info) return null;

  const btn = big
    ? "grid h-[38px] w-[38px] place-items-center rounded-[11px] text-text transition hover:bg-panel3"
    : "grid h-[30px] w-[30px] place-items-center rounded-[7px] text-dim transition hover:bg-panel3 hover:text-text";

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setAberto((v) => !v)} title="Sobre esta tela" aria-label="Sobre esta tela" className={btn}>
        <Info size={big ? 20 : 17} strokeWidth={1.9} />
      </button>

      {aberto && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-[80] w-[300px] max-w-[88vw] overflow-hidden rounded-[12px] border border-border bg-panel shadow-token">
          <div className="flex items-start justify-between gap-2 border-b border-hair px-3.5 py-2.5">
            <span className="text-[12.5px] font-bold text-text">{info.titulo}</span>
            <button onClick={() => setAberto(false)} aria-label="Fechar" className="-mr-1 text-faint transition hover:text-text">
              <X size={14} />
            </button>
          </div>
          <div className="px-3.5 py-3">
            <p className="text-[12px] leading-relaxed text-dim">{info.resumo}</p>
            {info.topicos?.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {info.topicos.map((t, i) => (
                  <li key={i} className="flex gap-2 text-[12px] leading-snug text-text">
                    <span className="mt-[6px] h-1 w-1 flex-none rounded-full bg-accent" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
