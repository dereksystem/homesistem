import { useEffect, useState } from "react";

const CHAVE = "homecare_theme";

/** Lê o tema atual aplicado no <html> (definido pelo script inline do index.html). */
function temaAtual() {
  if (typeof document === "undefined") return "claro";
  return document.documentElement.getAttribute("data-theme") || "claro";
}

/**
 * Hook de tema claro/escuro. Aplica o atributo `data-theme` no <html> e
 * persiste a escolha em localStorage. As cores trocam via variáveis CSS.
 */
export function useTheme() {
  const [tema, setTema] = useState(temaAtual);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", tema);
    try {
      localStorage.setItem(CHAVE, tema);
    } catch {
      /* ignora indisponibilidade do storage */
    }
  }, [tema]);

  const alternar = () => setTema((t) => (t === "escuro" ? "claro" : "escuro"));
  return { tema, escuro: tema === "escuro", alternar };
}
