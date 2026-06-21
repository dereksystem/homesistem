import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// HTTPS habilitado sob demanda (HTTPS=true), p/ a câmera funcionar pela rede no celular.
const usarHttps = process.env.HTTPS === "true";

// Em dev, /api é encaminhado para o backend FastAPI (evita CORS no navegador).
export default defineConfig({
  plugins: [react(), ...(usarHttps ? [basicSsl()] : [])],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
        ws: true, // encaminha também o WebSocket de alertas
      },
    },
  },
});
