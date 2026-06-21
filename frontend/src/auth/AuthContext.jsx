import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  // Ao abrir o app, se houver token salvo, valida via /me.
  useEffect(() => {
    const token = localStorage.getItem("homecare_token");
    if (!token) {
      setCarregando(false);
      return;
    }
    api
      .get("/me")
      .then((r) => setUsuario(r.data))
      .catch(() => localStorage.removeItem("homecare_token"))
      .finally(() => setCarregando(false));
  }, []);

  async function login(email, senha) {
    // O backend espera form-urlencoded (OAuth2): username = e-mail.
    const form = new URLSearchParams({ username: email, password: senha });
    const { data } = await api.post("/auth/login", form, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    localStorage.setItem("homecare_token", data.access_token);
    const me = await api.get("/me");
    setUsuario(me.data);
    return { ...data, usuario: me.data };
  }

  function logout() {
    localStorage.removeItem("homecare_token");
    localStorage.removeItem("homecare_paciente");
    setUsuario(null);
  }

  async function recarregarUsuario() {
    const me = await api.get("/me");
    setUsuario(me.data);
    return me.data;
  }

  // Ambiente da interface, derivado do perfil (espelha o campo do backend).
  const ambiente = usuario
    ? usuario.perfil === "ENFERMEIRO"
      ? "ENFERMEIRO"
      : "ADMINISTRATIVO"
    : null;

  const valor = useMemo(
    () => ({ usuario, ambiente, carregando, login, logout, recarregarUsuario, autenticado: !!usuario }),
    [usuario, ambiente, carregando]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve ser usado dentro de <AuthProvider>");
  return ctx;
}
