/** @type {import('tailwindcss').Config} */
export default {
  // Tema escuro controlado pelo atributo data-thema no <html> (ver index.html).
  darkMode: ['selector', '[data-theme="escuro"]'],
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Fonte principal do novo design.
        sans: ['"Public Sans"', "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        // ===== Tokens semânticos (Novo_estilo) — apontam para variáveis CSS,
        // então trocam de valor automaticamente entre tema claro/escuro. =====
        bg: "var(--bg)",
        panel: "var(--panel)",
        panel2: "var(--panel2)",
        panel3: "var(--panel3)",
        border: "var(--border)",
        hair: "var(--hair)",
        text: "var(--text)",
        dim: "var(--dim)",
        faint: "var(--faint)",
        titlebar: "var(--titlebar)",
        sidebar: "var(--sidebar)",
        deep: "var(--deep)",
        warn: "var(--warn)",
        "warn-bg": "var(--warn-bg)",
        danger: "var(--danger)",
        "danger-bg": "var(--danger-bg)",
        ok: "var(--ok)",
        accent: "var(--accent)",
        mint: "var(--mint)",

        // Paleta da marca HomeCare (legado — telas ainda não migradas).
        brand: {
          50: "#ecfdf5",
          100: "#d1fae5",
          200: "#a7f3d0",
          300: "#6ee7b7",
          400: "#34d399",
          500: "#10b981",
          600: "#0f9b6e",
          700: "#0f6e56",
          800: "#115e4a",
          900: "#134e3f",
        },
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 4px 16px -4px rgb(15 23 42 / 0.08)",
        card: "0 1px 3px 0 rgb(15 23 42 / 0.06), 0 8px 24px -8px rgb(15 23 42 / 0.10)",
        glow: "0 10px 30px -10px rgb(16 185 129 / 0.45)",
        // Sombras do novo design (referenciam variáveis CSS).
        token: "var(--shadow)",
        win: "var(--shadow-win)",
      },
      keyframes: {
        livedot: {
          "0%,100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: ".35", transform: "scale(.7)" },
        },
        slidein: {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        drawerin: {
          from: { transform: "translateX(-100%)" },
          to: { transform: "translateX(0)" },
        },
        toastin: {
          from: { transform: "translateY(20px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        sheetin: {
          from: { transform: "translateY(101%)" },
          to: { transform: "translateY(0)" },
        },
      },
      animation: {
        livedot: "livedot 1.6s infinite",
        slidein: "slidein .22s ease",
        drawerin: "drawerin .22s ease",
        toastin: "toastin .25s ease",
        sheetin: "sheetin .3s cubic-bezier(.32,.72,0,1)",
      },
    },
  },
  plugins: [],
};
