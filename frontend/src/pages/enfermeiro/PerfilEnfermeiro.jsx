import { useState } from "react";
import { Camera, Download, LogOut, Moon, RefreshCw, ShieldCheck, Sun, User } from "lucide-react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { useTheme } from "../../theme.js";
import { useToast } from "../../components/Toast.jsx";

const iniciais = (nome) =>
  (nome || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export default function PerfilEnfermeiro() {
  const { usuario, logout, recarregarUsuario } = useAuth();
  const { paciente, setPaciente } = usePaciente();
  const { escuro, alternar } = useTheme();
  const toast = useToast();
  const [nome, setNome] = useState(usuario?.usuNome || "");
  const [editar, setEditar] = useState(false);

  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [trocandoSenha, setTrocandoSenha] = useState(false);

  async function salvarPerfil(e) {
    e.preventDefault();
    try {
      await api.put("/me", { usuNome: nome });
      await recarregarUsuario();
      toast.success("Perfil atualizado.");
      setEditar(false);
    } catch {
      toast.error("Não foi possível salvar.");
    }
  }

  async function trocarSenha(e) {
    e.preventDefault();
    try {
      await api.post("/me/senha", { senha_atual: senhaAtual, senha_nova: senhaNova });
      setSenhaAtual(""); setSenhaNova("");
      toast.success("Senha alterada com sucesso.");
      setTrocandoSenha(false);
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Não foi possível alterar a senha.");
    }
  }

  // Contexto seguro = câmera liberada (https/localhost). Se não, oferecer a CA.
  const contextoSeguro = typeof window !== "undefined" && window.isSecureContext;

  const campo = "w-full rounded-lg border border-border bg-panel px-3 py-2 text-[13px] text-text outline-none placeholder:text-faint focus:border-accent";
  const linha = "flex items-center justify-between border-b border-hair p-3.5 last:border-b-0";
  const linhaLbl = "flex items-center gap-2.5 text-[13.5px] font-semibold text-text";

  return (
    <div className="p-3.5 pb-5 animate-[fadein_.2s_ease]">
      {/* Cartão do usuário */}
      <div className="flex items-center gap-3.5 rounded-[18px] border border-border bg-panel p-4 shadow-token">
        <span className="grid h-14 w-14 flex-none place-items-center rounded-full bg-accent text-[20px] font-extrabold text-white">
          {iniciais(usuario?.usuNome)}
        </span>
        <div>
          <div className="text-[17px] font-extrabold text-text">{usuario?.usuNome}</div>
          <div className="text-[12.5px] text-dim">{usuario?.usuEmail}</div>
        </div>
      </div>

      {/* Paciente vinculado */}
      {paciente && (
        <div className="mt-3.5 rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Paciente vinculado</div>
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-mint text-accent">
              <User size={20} strokeWidth={1.7} />
            </span>
            <div className="flex-1 text-[14px] font-bold text-text">{paciente.pacNome}</div>
            <button onClick={() => setPaciente(null)} className="text-[11.5px] font-semibold text-accent">trocar</button>
          </div>
        </div>
      )}

      {/* Editar perfil */}
      <div className="mt-3.5 overflow-hidden rounded-[16px] border border-border bg-panel shadow-token">
        <button onClick={() => setEditar((v) => !v)} className={linha + " w-full text-left"}>
          <span className={linhaLbl}><User size={19} strokeWidth={1.7} className="text-dim" /> Editar nome</span>
          <span className="text-[11.5px] font-semibold text-accent">{editar ? "fechar" : "editar"}</span>
        </button>
        {editar && (
          <form onSubmit={salvarPerfil} className="p-3.5">
            <input value={nome} onChange={(e) => setNome(e.target.value)} required className={`${campo} mb-2`} />
            <button className="w-full rounded-lg bg-accent py-2 text-[13px] font-bold text-white transition hover:brightness-105">Salvar</button>
          </form>
        )}
      </div>

      {/* Configurações */}
      <div className="mt-3.5 overflow-hidden rounded-[16px] border border-border bg-panel shadow-token">
        <button onClick={alternar} className={linha + " w-full text-left"}>
          <span className={linhaLbl}>
            {escuro ? <Sun size={19} strokeWidth={1.7} className="text-dim" /> : <Moon size={19} strokeWidth={1.7} className="text-dim" />}
            Tema {escuro ? "claro" : "escuro"}
          </span>
        </button>
        <div className={linha}>
          <span className={linhaLbl}><RefreshCw size={19} strokeWidth={1.7} className="text-dim" /> Sincronização offline</span>
          <span className="text-[11.5px] font-bold text-ok">Ativa</span>
        </div>
      </div>

      {/* Leitor de código (câmera) — instalar a CA p/ usar pela rede */}
      <div className="mt-3.5 overflow-hidden rounded-[16px] border border-border bg-panel shadow-token">
        <div className="flex items-center gap-2.5 border-b border-hair p-3.5">
          <span className={linhaLbl}><Camera size={19} strokeWidth={1.7} className="text-dim" /> Leitor de código (câmera)</span>
        </div>
        <div className="p-3.5">
          {contextoSeguro ? (
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ok">
              <ShieldCheck size={15} strokeWidth={2} /> Câmera liberada neste dispositivo.
            </p>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-dim">
              Para usar o leitor por aqui, instale o certificado deste servidor <b>uma vez</b> neste aparelho.
            </p>
          )}
          <a
            href="/rootCA.pem"
            download="HomeCare-CA.pem"
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-accent bg-mint py-2 text-[13px] font-bold text-accent transition hover:brightness-105"
          >
            <Download size={16} strokeWidth={2} /> Baixar certificado (CA)
          </a>
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
            <b>Android:</b> Configurações → Segurança → Instalar certificado → Certificado CA.<br />
            <b>iPhone:</b> instale o perfil baixado e ative em Ajustes → Geral → Sobre → Confiança de Certificado.
          </p>
        </div>
      </div>

      {/* Alterar senha */}
      <form onSubmit={trocarSenha} className="mt-3.5 rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
        <button type="button" onClick={() => setTrocandoSenha((v) => !v)} className="mb-1 flex w-full items-center justify-between">
          <span className="text-[13.5px] font-semibold text-text">Alterar senha</span>
          <span className="text-[11.5px] font-semibold text-accent">{trocandoSenha ? "fechar" : "alterar"}</span>
        </button>
        {trocandoSenha && (
          <div className="mt-2">
            <input type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)}
                   placeholder="Senha atual" required autoComplete="current-password" className={`${campo} mb-2`} />
            <input type="password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)}
                   placeholder="Nova senha" required autoComplete="new-password" className={`${campo} mb-2`} />
            <button className="w-full rounded-lg bg-accent py-2 text-[13px] font-bold text-white transition hover:brightness-105">Trocar senha</button>
          </div>
        )}
      </form>

      <button onClick={logout}
              className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-[14px] border border-danger bg-danger-bg py-3 text-[14px] font-bold text-danger">
        <LogOut size={18} strokeWidth={1.9} /> Sair
      </button>
    </div>
  );
}
