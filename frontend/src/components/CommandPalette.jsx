import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CornerDownLeft, Search } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { leafItems } from "../menu.js";

// Paleta de comandos (Ctrl/Cmd+K): busca qualquer tela do painel e navega.
// Abre pelo atalho de teclado ou pelo evento "homecare:cmdk" (campos de busca).
export default function CommandPalette() {
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);

  const itens = useMemo(() => leafItems(usuario?.modulos), [usuario?.modulos]);
  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return itens;
    return itens.filter(
      (i) => i.rotulo.toLowerCase().includes(t) || i.areaRotulo.toLowerCase().includes(t)
    );
  }, [itens, q]);

  useEffect(() => {
    const abrir = () => setAberto(true);
    const atalho = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberto((v) => !v);
      }
    };
    window.addEventListener("homecare:cmdk", abrir);
    window.addEventListener("keydown", atalho);
    return () => {
      window.removeEventListener("homecare:cmdk", abrir);
      window.removeEventListener("keydown", atalho);
    };
  }, []);

  useEffect(() => {
    if (aberto) {
      setQ(""); setSel(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [aberto]);

  useEffect(() => setSel(0), [q]);

  if (!aberto) return null;

  const ir = (item) => { setAberto(false); navigate(item.to); };

  const onKey = (e) => {
    if (e.key === "Escape") return setAberto(false);
    if (e.key === "ArrowDown") { e.preventDefault(); return setSel((s) => Math.min(s + 1, filtrados.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); return setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === "Enter" && filtrados[sel]) { e.preventDefault(); ir(filtrados[sel]); }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 pt-[12vh]"
      onMouseDown={() => setAberto(false)}
    >
      <div
        className="w-[min(560px,92vw)] overflow-hidden rounded-[13px] border border-border bg-panel shadow-token"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-hair px-3.5">
          <Search size={17} strokeWidth={1.8} className="text-faint" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Buscar telas, cadastros, relatórios…"
            className="h-[46px] flex-1 bg-transparent text-[13.5px] text-text outline-none placeholder:text-faint"
          />
          <kbd className="rounded border border-border bg-panel2 px-1.5 py-0.5 text-[10px] font-semibold text-faint">esc</kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto py-1.5">
          {filtrados.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12.5px] text-dim">Nada encontrado para “{q}”.</p>
          ) : (
            filtrados.map((i, idx) => (
              <button
                key={i.to}
                onMouseEnter={() => setSel(idx)}
                onClick={() => ir(i)}
                className={`flex w-full items-center gap-3 px-3.5 py-2 text-left text-[13px] transition ${
                  idx === sel ? "bg-mint text-accent" : "text-text hover:bg-panel2"
                }`}
              >
                <i.Icone size={16} strokeWidth={1.8} className={idx === sel ? "text-accent" : "text-dim"} />
                <span className="flex-1 font-medium">{i.rotulo}</span>
                <span className="text-[11px] text-faint">{i.areaRotulo}</span>
                {idx === sel && <CornerDownLeft size={13} className="text-accent" />}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
