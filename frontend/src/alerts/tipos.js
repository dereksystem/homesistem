/**
 * Fonte única de rótulo e cor por tipo de alerta.
 *
 * `aleTipo` é um valor de banco (SCREAMING_SNAKE_CASE) e não deve chegar à tela
 * como está: o farmacêutico não precisa saber que a constante se chama
 * LOTE_VENCIDO_BLOQUEADO. Antes deste módulo, as três telas que mostram alertas
 * imprimiam o valor cru e cada uma carregava a sua própria cópia da função de cor.
 */

const ROTULOS = {
  EMERGENCIA: "Emergência",
  LOTE_VENCIDO_BLOQUEADO: "Lote vencido bloqueado",
  VENCIDO_NA_CASA: "Vencido na casa",
  ENVIO_VALIDADE_CURTA: "Envio com validade curta",
  CONFIRMADO_COM_FALTA: "Entrega com falta",
  VALIDADE_PROXIMA: "Validade próxima",
};

/** Rótulo legível do tipo. Tipo desconhecido vira texto apresentável, nunca o valor cru. */
export function rotuloAlerta(tipo) {
  if (!tipo) return "Alerta";
  if (ROTULOS[tipo]) return ROTULOS[tipo];
  // Fallback: ALGUM_TIPO_NOVO -> "Algum tipo novo". Garante que um tipo criado no
  // backend sem passar por aqui ainda apareça apresentável em vez de gritando.
  const texto = tipo.replace(/_/g, " ").toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Cor do tipo, nos tokens do design system. */
export function estiloAlerta(tipo) {
  if (tipo === "EMERGENCIA") return { cor: "var(--danger)", bg: "var(--danger-bg)" };
  return { cor: "var(--warn)", bg: "var(--warn-bg)" };
}
