import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./auth/AuthContext.jsx";
import { PatientProvider } from "./patient/PatientContext.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { AlertsProvider } from "./alerts/AlertsContext.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <PatientProvider>
          <ToastProvider>
            <AlertsProvider>
              <App />
            </AlertsProvider>
          </ToastProvider>
        </PatientProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// Registra o service worker (PWA) — só em produção para não atrapalhar o dev.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
