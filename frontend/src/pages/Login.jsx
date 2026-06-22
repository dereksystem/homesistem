import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { HeartPulse, Loader2, Lock, Mail } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await login(email, senha);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setErro(err.response?.data?.detail || "Não foi possível entrar. Verifique e-mail e senha.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-slate-900 p-6">
      {/* Fundo com gradiente e brilhos */}
      <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900" />
      <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-400/30 blur-3xl" />
      <div className="absolute -bottom-32 -right-16 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />

      <form
        onSubmit={aoEnviar}
        className="relative z-10 w-full max-w-sm rounded-3xl border border-white/15 bg-white/95 p-7 shadow-2xl backdrop-blur"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-glow">
            <HeartPulse size={28} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">HomeCare</h1>
          <p className="mt-1 text-sm text-slate-500">Gestão de medicamentos e estoque</p>
        </div>

        {erro && (
          <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-100">{erro}</div>
        )}

        <label className="label">ID ou e-mail</label>
        <div className="relative mb-4">
          <Mail size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text" value={email} onChange={(e) => setEmail(e.target.value)} required
            autoComplete="username" placeholder="ID do usuário ou e-mail" className="input pl-10"
          />
        </div>

        <label className="label">Senha</label>
        <div className="relative mb-6">
          <Lock size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required
            autoComplete="current-password" placeholder="••••••••" className="input pl-10"
          />
        </div>

        <button type="submit" disabled={enviando} className="btn-primary w-full">
          {enviando ? (<><Loader2 size={18} className="animate-spin" /> Entrando…</>) : "Entrar"}
        </button>
      </form>
    </div>
  );
}
