import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Heart, Loader2, Lock, User } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { usePaciente } from "../patient/PatientContext.jsx";

export default function Login() {
  const { login } = useAuth();
  const { setPaciente } = usePaciente();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [lembrar, setLembrar] = useState(true);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await login(email, senha, lembrar);
      // Toda nova conexão começa sem paciente ativo: o enfermeiro escolhe de novo.
      setPaciente(null);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setErro(err.response?.data?.detail || "Não foi possível entrar. Verifique e-mail e senha.");
    } finally {
      setEnviando(false);
    }
  }

  const campo =
    "h-11 w-full rounded-lg border border-border bg-panel pl-10 pr-3 text-[13px] text-text outline-none placeholder:text-faint focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden p-6"
         style={{ background: "linear-gradient(140deg, var(--deep), var(--accent))" }}>
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-16 h-80 w-80 rounded-full bg-white/10 blur-3xl" />

      <form onSubmit={aoEnviar}
            className="relative z-10 w-full max-w-sm rounded-[22px] border border-border bg-panel p-7 shadow-win">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-white">
            <Heart size={28} strokeWidth={2.2} />
          </div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-text">HomeCare</h1>
          <p className="mt-1 text-[12.5px] text-dim">Gestão de medicamentos e estoque</p>
        </div>

        {erro && (
          <div className="mb-4 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{erro}</div>
        )}

        <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">ID ou e-mail</label>
        <div className="relative mb-4">
          <User size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input type="text" value={email} onChange={(e) => setEmail(e.target.value)} required
                 autoComplete="username" placeholder="ID do usuário ou e-mail" className={campo} />
        </div>

        <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">Senha</label>
        <div className="relative mb-4">
          <Lock size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input type={mostrarSenha ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} required
                 autoComplete="current-password" placeholder="••••••••" className={`${campo} pr-11`} />
          <button type="button" onClick={() => setMostrarSenha((v) => !v)}
                  aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                  title={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-faint transition hover:bg-panel3 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {mostrarSenha ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        <label className="mb-6 flex cursor-pointer items-center gap-2 text-[12.5px] text-dim">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />
          Manter conectado
        </label>

        <button type="submit" disabled={enviando}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[14px] font-bold text-white transition hover:brightness-105 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel">
          {enviando ? (<><Loader2 size={18} className="animate-spin" /> Entrando…</>) : "Entrar"}
        </button>
      </form>
    </div>
  );
}
