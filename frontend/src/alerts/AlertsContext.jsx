import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client.js";
import { getToken } from "../auth/tokenStore.js";
import { useAuth } from "../auth/AuthContext.jsx";

// Fonte ÚNICA de alertas da Coordenação: uma só conexão WebSocket + uma lista,
// consumida pelo sino (NotificationsBell) e pelo Dashboard.
const AlertsContext = createContext({ alertas: [], aoVivo: false, marcarLido: () => {} });

const podeVerAlertas = (perfil) => perfil === "ADMINISTRADOR" || perfil === "FARMACEUTICO";

export function AlertsProvider({ children }) {
  const { usuario } = useAuth();
  const [alertas, setAlertas] = useState([]);
  const [aoVivo, setAoVivo] = useState(false);

  const ativo = !!usuario && podeVerAlertas(usuario.perfil);

  useEffect(() => {
    if (!ativo) {
      setAlertas([]);
      setAoVivo(false);
      return;
    }
    let montado = true;

    api.get("/alertas", { params: { apenas_nao_lidos: true } })
      .then((r) => { if (montado) setAlertas(r.data); })
      .catch(() => {});

    let ws;
    const token = getToken();
    if (token) {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/api/v1/ws/alertas?token=${token}`);
      ws.onopen = () => montado && setAoVivo(true);
      ws.onclose = () => montado && setAoVivo(false);
      ws.onmessage = (ev) => {
        try {
          const a = JSON.parse(ev.data);
          setAlertas((atual) => (atual.some((x) => x.aleId === a.aleId) ? atual : [a, ...atual]));
        } catch {
          /* ignora */
        }
      };
    }

    return () => { montado = false; if (ws) ws.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, usuario?.usuId]);

  const marcarLido = useCallback(async (id) => {
    try { await api.put(`/alertas/${id}/lido`); } catch { /* ignora */ }
    setAlertas((x) => x.filter((a) => a.aleId !== id));
  }, []);

  return (
    <AlertsContext.Provider value={{ alertas, aoVivo, marcarLido }}>
      {children}
    </AlertsContext.Provider>
  );
}

export function useAlerts() {
  return useContext(AlertsContext);
}
