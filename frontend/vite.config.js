import fs from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// HTTPS habilitado sob demanda (HTTPS=true), p/ a câmera funcionar pela rede no celular.
const usarHttps = process.env.HTTPS === "true";

// Certificado confiável gerado pelo mkcert (válido para o IP da rede). Se existir,
// usamos ele — sem avisos no celular (após instalar a CA no aparelho). Caso
// contrário, cai no certificado autoassinado do basic-ssl.
const certPem = new URL("./certs/cert.pem", import.meta.url);
const keyPem = new URL("./certs/key.pem", import.meta.url);
const temCertMkcert = usarHttps && fs.existsSync(certPem) && fs.existsSync(keyPem);

// Em dev, /api é encaminhado para o backend FastAPI (evita CORS no navegador).
export default defineConfig({
  plugins: [react(), ...(usarHttps && !temCertMkcert ? [basicSsl()] : [])],
  server: {
    // host: true expõe o servidor em toda a rede local (0.0.0.0), para acesso
    // de celulares/tablets/outros PCs via http://<IP-da-maquina>:5173.
    host: true,
    port: 5173,
    strictPort: true,
    https: temCertMkcert ? { cert: fs.readFileSync(certPem), key: fs.readFileSync(keyPem) } : undefined,
    proxy: {
      "/api": {
        // O proxy roda na máquina do servidor, então alcança o backend em
        // localhost — os dispositivos da rede só falam com o Vite (:5173).
        target: "http://localhost:8000",
        changeOrigin: true,
        ws: true, // encaminha também o WebSocket de alertas
      },
    },
  },
});
