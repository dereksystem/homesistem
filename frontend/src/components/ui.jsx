/**
 * Kit de UI do novo design (Novo_estilo) baseado em tokens (var CSS),
 * compatível com tema claro/escuro. Use nas telas do painel administrativo.
 */

/* Anel de foco para navegação por teclado.
   Usa focus-visible (não focus) para não aparecer no clique de mouse — é o que
   permite manter o visual limpo sem deixar quem usa Tab sem referência na tela.
   FOCO_BOTAO tem offset porque botões ficam sobre painéis; FOCO_CAMPO não tem,
   já que o próprio campo tem borda. */
const FOCO_BOTAO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const FOCO_CAMPO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

// Cabeçalho de tela: título grande + subtítulo + ações à direita.
export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-[18px] font-extrabold tracking-[-0.02em] text-text sm:text-[21px]">{title}</h1>
        {subtitle && <p className="mt-px text-[12.5px] text-dim">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-none items-center gap-2">{children}</div>}
    </div>
  );
}

// Botão. variant: "primary" (accent) | "ghost" (contornado).
export function Btn({ variant = "primary", className = "", ...props }) {
  const base =
    `inline-flex h-[30px] items-center justify-center gap-1.5 rounded-[7px] px-3 text-xs font-semibold transition disabled:opacity-50 disabled:pointer-events-none font-sans ${FOCO_BOTAO}`;
  const estilos = {
    primary: "bg-accent text-white hover:brightness-105",
    ghost: "border border-border bg-panel2 text-text hover:bg-panel3",
    danger: "bg-danger text-white hover:brightness-105",
  };
  return <button className={`${base} ${estilos[variant]} ${className}`} {...props} />;
}

// Cartão/painel padrão.
export function Card({ className = "", children }) {
  return (
    <div className={`overflow-hidden rounded-[11px] border border-border bg-panel shadow-token ${className}`}>
      {children}
    </div>
  );
}

// Campo de texto.
export function Input({ className = "", ...props }) {
  return (
    <input
      className={`h-[34px] w-full rounded-lg border border-border bg-panel px-3 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-accent ${FOCO_CAMPO} ${className}`}
      {...props}
    />
  );
}

// Campo de seleção.
export function Select({ className = "", children, ...props }) {
  return (
    <select
      className={`h-[34px] w-full rounded-lg border border-border bg-panel px-2.5 text-[12.5px] text-text outline-none focus:border-accent ${FOCO_CAMPO} ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

// Busca com ícone de lupa.
export function SearchInput({ className = "", ...props }) {
  return (
    <div className={`relative ${className}`}>
      <svg
        width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round"
        className="pointer-events-none absolute left-2.5 top-[9px] text-faint"
      >
        <circle cx="11" cy="11" r="6" /><path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        className={`h-8 w-full rounded-lg border border-border bg-panel pl-8 pr-3 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-accent ${FOCO_CAMPO}`}
        {...props}
      />
    </div>
  );
}

// Chip/badge colorido. Passe cor e bg (variáveis CSS ou hex).
export function Badge({ cor = "var(--dim)", bg = "var(--panel3)", children, className = "" }) {
  return (
    <span
      className={`inline-block rounded-[5px] px-[7px] py-0.5 text-[9.5px] font-bold tracking-[0.04em] ${className}`}
      style={{ color: cor, background: bg }}
    >
      {children}
    </span>
  );
}

// Banner de erro.
export function ErrorMsg({ children }) {
  if (!children) return null;
  return (
    <div className="mb-3 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{children}</div>
  );
}

// Estados de tabela: cabeçalho e célula vazia.
export function TableEmpty({ children = "Nenhum registro." }) {
  return <p className="px-4 py-5 text-[12.5px] text-dim">{children}</p>;
}

// Botão de ação de linha (ícone + tooltip). Padrão para editar/remover/etc.
export function IconBtn({ title, onClick, danger = false, children }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title}
            className={`grid h-7 w-7 place-items-center rounded-md border border-border bg-panel transition hover:bg-panel3 ${FOCO_BOTAO} ${
              danger ? "text-faint hover:text-danger" : "text-dim hover:text-text"}`}>
      {children}
    </button>
  );
}

// Placeholder de carregamento (shimmer). Use enquanto os dados chegam.
export function Skeleton({ className = "" }) {
  return <div className={`animate-pulse rounded-md bg-panel2 ${className}`} />;
}

// Linhas de skeleton para listas/tabelas.
export function SkeletonList({ rows = 5 }) {
  return (
    <Card>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-hair px-4 py-3 last:border-b-0">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </Card>
  );
}

// Estado vazio "convite": ícone + título + descrição + ação opcional (children).
export function EmptyState({ Icone, titulo, descricao, children }) {
  return (
    <Card className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {Icone && (
        <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-panel2 text-dim">
          <Icone size={24} strokeWidth={1.7} />
        </span>
      )}
      <div className="text-[14px] font-bold text-text">{titulo}</div>
      {descricao && <div className="max-w-[340px] text-[12.5px] leading-relaxed text-dim">{descricao}</div>}
      {children && <div className="mt-1.5">{children}</div>}
    </Card>
  );
}

// Mistura de cor para fundos suaves (token + transparência).
export const tint = (cor, pct = 14) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;

const SKY = "#0ea5e9";

// Mapeia status (e urgência) de Requisição para rótulo + cores do chip.
export function statusReq(status, urgencia) {
  if (urgencia === "EMERGENCIA" &&
      !["CONFIRMADO", "CONFIRMADO_COM_FALTA", "RECUSADO"].includes(status)) {
    return { label: "EMERGÊNCIA", cor: "var(--danger)", bg: "var(--danger-bg)" };
  }
  switch (status) {
    case "PEDIDO": return { label: "AGUARDANDO", cor: "var(--accent)", bg: tint("var(--accent)") };
    case "SEPARADO": return { label: "SEPARAÇÃO", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "ENVIADO": return { label: "A CAMINHO", cor: SKY, bg: tint(SKY) };
    case "ENTREGUE": return { label: "ENTREGUE", cor: "var(--ok)", bg: tint("var(--ok)") };
    case "CONFIRMADO": return { label: "CONFIRMADO", cor: "var(--ok)", bg: tint("var(--ok)") };
    case "CONFIRMADO_COM_FALTA": return { label: "C/ FALTA", cor: "var(--warn)", bg: "var(--warn-bg)" };
    case "RECUSADO": return { label: "RECUSADO", cor: "var(--danger)", bg: "var(--danger-bg)" };
    default: return { label: status, cor: "var(--dim)", bg: "var(--panel3)" };
  }
}
