import axios from "axios";
import { clearToken, getToken } from "../auth/tokenStore.js";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
});

// Injeta o token JWT salvo em todas as requisições.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Se o token expirar/for inválido, limpa a sessão e volta ao login.
api.interceptors.response.use(
  (resp) => resp,
  (error) => {
    if (error.response?.status === 401) {
      clearToken();
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default api;
