import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Estado que vive na query string em vez de só na memória do componente.
 *
 * Usa-se como `useState`, mas o valor sobrevive ao refresh, volta certo no
 * botão Voltar e, principalmente, torna a tela compartilhável: o farmacêutico
 * que filtra um relatório consegue mandar o link para o colega.
 *
 * Duas decisões que valem explicação:
 *
 * - `replace: true` — filtrar não deve empilhar histórico. Sem isso, digitar
 *   "dipirona" na busca criaria oito entradas e o Voltar viraria uma viagem
 *   letra a letra de volta.
 * - o parâmetro some da URL quando o valor é o padrão. Mantém o link curto e
 *   legível, em vez de arrastar `?ativo=&grupo=&estoque=` sem conteúdo.
 */
export function useParamEstado(chave, padrao = "") {
  const [params, setParams] = useSearchParams();
  const valor = params.get(chave) ?? padrao;

  const definir = useCallback(
    (novo) => {
      setParams(
        (atual) => {
          const p = new URLSearchParams(atual);
          const v = typeof novo === "function" ? novo(p.get(chave) ?? padrao) : novo;
          if (v === padrao || v === "" || v === null || v === undefined) p.delete(chave);
          else p.set(chave, String(v));
          return p;
        },
        { replace: true }
      );
    },
    [chave, padrao, setParams]
  );

  return [valor, definir];
}

/** Igual ao anterior, para valores numéricos (página, itens por página). */
export function useParamNumero(chave, padrao) {
  const [texto, definirTexto] = useParamEstado(chave, String(padrao));
  const numero = Number(texto);
  const valor = Number.isFinite(numero) && numero > 0 ? numero : padrao;
  const definir = useCallback((novo) => definirTexto(String(novo)), [definirTexto]);
  return [valor, definir];
}

/**
 * Atualiza vários parâmetros de uma vez. Necessário quando uma ação muda mais
 * de um valor junto — trocar um filtro também volta para a página 1 — para que
 * seja uma navegação só, e não duas em sequência.
 */
export function useDefinirParams() {
  const [, setParams] = useSearchParams();
  return useCallback(
    (mudancas) => {
      setParams(
        (atual) => {
          const p = new URLSearchParams(atual);
          for (const [chave, v] of Object.entries(mudancas)) {
            if (v === "" || v === null || v === undefined) p.delete(chave);
            else p.set(chave, String(v));
          }
          return p;
        },
        { replace: true }
      );
    },
    [setParams]
  );
}
