import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client.js";
import { getToken } from "../auth/tokenStore.js";
import { useAuth } from "../auth/AuthContext.jsx";

// Fonte ÚNICA de alertas da Coordenação: uma só conexão WebSocket + uma lista,
// consumida pelo sino (NotificationsBell) e pelo Dashboard.
const AlertsContext = createContext({ alertas: [], aoVivo: "offline", marcarLido: () => {} });

const podeVerAlertas = (perfil) => perfil === "ADMINISTRADOR" || perfil === "FARMACEUTICO";

// Teto do backoff. Chegar nele significa que já se tentou 1s, 2s, 4s, 8s e 16s
// sem sucesso: não é mais oscilação de rede, é o backend fora do ar.
const TETO_RECONEXAO_MS = 30000;

export function AlertsProvider({ children }) {
  const { usuario } = useAuth();
  const [alertas, setAlertas] = useState([]);
  const [aoVivo, setAoVivo] = useState("offline");

  const ativo = !!usuario && podeVerAlertas(usuario.perfil);

  useEffect(() => {
    if (!ativo) {
      setAlertas([]);
      setAoVivo("offline");
      return;
    }
    let montado = true;
    let ws = null;
    let tentativa = 0;
    let timerReconexao = null;
    let timerPing = null;
    let timerPong = null;
    let timerReconciliar = null;

    const buscar = () =>
      api.get("/alertas", { params: { apenas_nao_lidos: true } })
        .then((r) => { if (montado) setAlertas(r.data); })
        .catch(() => {});

    const limparTimers = () => {
      clearInterval(timerPing);
      clearTimeout(timerPong);
    };

    const agendarReconexao = () => {
      if (!montado) return;
      // 1s, 2s, 4s... até 30s, com jitter para não sincronizar vários clientes.
      const base = Math.min(1000 * 2 ** tentativa, TETO_RECONEXAO_MS);
      const espera = base * (0.5 + Math.random() / 2);
      tentativa += 1;
      // Enquanto o backoff cresce, é queda passageira (âmbar). No teto, escala para
      // "offline": sem isso o âmbar ficaria eterno e um backend morto passaria por
      // instabilidade momentânea. Continua tentando — offline é o que se mostra,
      // não desistência.
      setAoVivo(base >= TETO_RECONEXAO_MS ? "offline" : "reconectando");
      timerReconexao = setTimeout(conectar, espera);
    };

    const conectar = () => {
      if (!montado) return;
      const token = getToken();
      if (!token) return;
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/api/v1/ws/alertas?token=${token}`);

      ws.onopen = () => {
        if (!montado) return;
        tentativa = 0;
        setAoVivo("ao-vivo");
        buscar();            // reconcilia o que chegou enquanto estávamos fora
        timerPing = setInterval(() => {
          if (ws?.readyState !== WebSocket.OPEN) return;
          ws.send("ping");
          // Sem pong na janela, a conexão está morta mesmo parecendo aberta.
          timerPong = setTimeout(() => ws?.close(), 10000);
        }, 25000);
      };

      ws.onmessage = (ev) => {
        if (ev.data === "pong") { clearTimeout(timerPong); return; }
        try {
          const a = JSON.parse(ev.data);
          setAlertas((atual) => (atual.some((x) => x.aleId === a.aleId) ? atual : [a, ...atual]));
        } catch {
          /* ignora payload inválido */
        }
      };

      ws.onclose = () => {
        limparTimers();
        if (montado) agendarReconexao();
      };
    };

    // Abrindo a conexão: ainda não é "offline" (que agora significa "desistimos de
    // achar que é passageiro"), senão toda carga de página piscaria o aviso de fora do ar.
    setAoVivo("reconectando");
    buscar();
    conectar();
    // Rede de segurança: mesmo com o socket aparentemente saudável, reconcilia.
    timerReconciliar = setInterval(buscar, 60000);

    return () => {
      montado = false;
      limparTimers();
      clearTimeout(timerReconexao);
      clearInterval(timerReconciliar);
      if (ws) { ws.onclose = null; ws.close(); }   // não reagenda ao desmontar
    };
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
