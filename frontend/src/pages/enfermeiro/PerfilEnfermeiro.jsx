import { useState } from "react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";

export default function PerfilEnfermeiro() {
  const { usuario, logout, recarregarUsuario } = useAuth();
  const [nome, setNome] = useState(usuario?.usuNome || "");
  const [msgPerfil, setMsgPerfil] = useState("");

  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [msgSenha, setMsgSenha] = useState("");
  const [erroSenha, setErroSenha] = useState("");

  async function salvarPerfil(e) {
    e.preventDefault();
    setMsgPerfil("");
    try {
      await api.put("/me", { usuNome: nome });
      await recarregarUsuario();
      setMsgPerfil("Perfil atualizado.");
    } catch {
      setMsgPerfil("Não foi possível salvar.");
    }
  }

  async function trocarSenha(e) {
    e.preventDefault();
    setMsgSenha(""); setErroSenha("");
    try {
      await api.post("/me/senha", { senha_atual: senhaAtual, senha_nova: senhaNova });
      setSenhaAtual(""); setSenhaNova("");
      setMsgSenha("Senha alterada com sucesso.");
    } catch (e2) {
      setErroSenha(e2.response?.data?.detail || "Não foi possível alterar a senha.");
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-gray-800">Perfil</h1>

      {/* Editar perfil */}
      <form onSubmit={salvarPerfil} className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-2 font-semibold text-gray-700">Editar perfil</p>
        <label className="mb-1 block text-sm text-gray-600">Nome</label>
        <input value={nome} onChange={(e) => setNome(e.target.value)} required
               className="mb-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <p className="mb-3 text-xs text-gray-400">E-mail: {usuario?.usuEmail} (não editável)</p>
        {msgPerfil && <p className="mb-2 text-sm text-green-700">{msgPerfil}</p>}
        <button className="w-full rounded-lg bg-brand-600 py-2 font-semibold text-white">Salvar</button>
      </form>

      {/* Alterar senha */}
      <form onSubmit={trocarSenha} className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-2 font-semibold text-gray-700">Alterar senha</p>
        <input type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)}
               placeholder="Senha atual" required autoComplete="current-password"
               className="mb-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input type="password" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)}
               placeholder="Nova senha" required autoComplete="new-password"
               className="mb-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        {msgSenha && <p className="mb-2 text-sm text-green-700">{msgSenha}</p>}
        {erroSenha && <p className="mb-2 text-sm text-red-700">{erroSenha}</p>}
        <button className="w-full rounded-lg bg-brand-600 py-2 font-semibold text-white">Trocar senha</button>
      </form>

      <button onClick={logout}
              className="w-full rounded-lg border border-red-200 bg-red-50 py-2.5 font-semibold text-red-700">
        Sair
      </button>
    </div>
  );
}
