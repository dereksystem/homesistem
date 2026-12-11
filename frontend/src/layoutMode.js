import { useEffect, useState } from "react";

const CHAVE = "homecare_layout";

function modoAtual() {
  if (typeof localStorage === "undefined") return "sidebar";
  return localStorage.getItem(CHAVE) === "topbar" ? "topbar" : "sidebar";
}

/**
 * Modo de navegação do painel administrativo: menu lateral (`sidebar`) ou
 * barra no topo (`topbar`). Persistido em localStorage, igual ao tema.
 */
export function useLayoutMode() {
  const [modo, setModo] = useState(modoAtual);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, modo);
    } catch {
      /* ignora indisponibilidade do storage */
    }
  }, [modo]);

  const alternar = () => setModo((m) => (m === "topbar" ? "sidebar" : "topbar"));
  return { modo, topo: modo === "topbar", alternar };
}
