// Armazenamento do token JWT com opção "manter conectado".
// - lembrar = true  -> localStorage  (persiste após fechar o navegador)
// - lembrar = false -> sessionStorage (some ao fechar a aba/navegador)
const CHAVE = "homecare_token";

export function setToken(token, lembrar) {
  try {
    if (lembrar) {
      localStorage.setItem(CHAVE, token);
      sessionStorage.removeItem(CHAVE);
    } else {
      sessionStorage.setItem(CHAVE, token);
      localStorage.removeItem(CHAVE);
    }
  } catch {
    /* storage indisponível — ignora */
  }
}

export function getToken() {
  try {
    return localStorage.getItem(CHAVE) || sessionStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(CHAVE);
    sessionStorage.removeItem(CHAVE);
  } catch {
    /* ignora */
  }
}
