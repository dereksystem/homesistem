import { useEffect, useState } from "react";

// Intervalo de atualização automática do Painel (Monitor de Requisições), em segundos.
// Guardado por dispositivo (localStorage), pois o painel costuma rodar num monitor fixo.
const CHAVE = "homecare_painel_refresh";
const PADRAO = 30;

export const OPCOES_REFRESH = [
  { valor: 0, rotulo: "Desligado", ajuda: "Só atualiza ao abrir ou após uma ação" },
  { valor: 5, rotulo: "5 segundos", ajuda: "Tempo quase real (mais requisições)" },
  { valor: 10, rotulo: "10 segundos", ajuda: null },
  { valor: 15, rotulo: "15 segundos", ajuda: null },
  { valor: 30, rotulo: "30 segundos", ajuda: "Recomendado" },
  { valor: 60, rotulo: "1 minuto", ajuda: "Menor consumo" },
];

export function getIntervaloPainel() {
  try {
    const raw = localStorage.getItem(CHAVE);
    if (raw === null) return PADRAO;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? v : PADRAO;
  } catch {
    return PADRAO;
  }
}

export function setIntervaloPainel(segundos) {
  try {
    localStorage.setItem(CHAVE, String(segundos));
  } catch {
    /* ignora indisponibilidade do storage */
  }
  window.dispatchEvent(new Event("homecare:painel-refresh"));
}

/** Lê o intervalo atual e reage a mudanças (na própria aba e em outras). */
export function usePainelRefresh() {
  const [seg, setSeg] = useState(getIntervaloPainel);
  useEffect(() => {
    const atualizar = () => setSeg(getIntervaloPainel());
    window.addEventListener("homecare:painel-refresh", atualizar);
    window.addEventListener("storage", atualizar);
    return () => {
      window.removeEventListener("homecare:painel-refresh", atualizar);
      window.removeEventListener("storage", atualizar);
    };
  }, []);
  return seg;
}
