import { useEffect, useMemo, useState } from "react";
import { Plus, UserCog } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, Input, PageHeader, SearchInput, Select, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const PERFIL_ROTULO = {
  ADMINISTRADOR: "Administrador",
  FARMACEUTICO: "Farmacêutico",
  ENFERMEIRO: "Enfermeiro",
};

const PERFIL_BADGE = {
  ADMINISTRADOR: { cor: "var(--danger)", bg: "var(--danger-bg)" },
  FARMACEUTICO: { cor: "var(--accent)", bg: "color-mix(in srgb, var(--accent) 14%, transparent)" },
  ENFERMEIRO: { cor: "#6366f1", bg: "color-mix(in srgb, #6366f1 14%, transparent)" },
};

export default function CadastroUsuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [grupos, setGrupos] = useState([]);
  const [busca, setBusca] = useState("");
  const [abrirForm, setAbrirForm] = useState(false);
  const [form, setForm] = useState({ usuNome: "", usuEmail: "", usuPerfil: "ENFERMEIRO", senha: "", usuGrupoId: "" });
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  async function carregar() {
    try {
      const [u, g] = await Promise.all([api.get("/usuarios"), api.get("/grupos-acesso")]);
      setUsuarios(u.data);
      setGrupos(g.data);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar (apenas Administrador acessa)."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function criar(e) {
    e.preventDefault();
    try {
      await api.post("/usuarios", {
        ...form,
        usuGrupoId: form.usuGrupoId ? Number(form.usuGrupoId) : null,
      });
      setForm({ usuNome: "", usuEmail: "", usuPerfil: "ENFERMEIRO", senha: "", usuGrupoId: "" });
      setAbrirForm(false);
      await carregar();
      toast.success("Usuário criado.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao criar usuário.");
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return usuarios;
    return usuarios.filter(
      (u) => u.usuNome.toLowerCase().includes(q) || u.usuEmail.toLowerCase().includes(q)
    );
  }, [usuarios, busca]);

  return (
    <div>
      <PageHeader title="Usuários" subtitle={`${usuarios.length} usuários · login pelo ID`}>
        <Btn onClick={() => setAbrirForm((v) => !v)}>
          <Plus size={14} strokeWidth={2.2} /> Novo usuário
        </Btn>
      </PageHeader>

      {abrirForm && (
        <Card className="mb-3 p-4">
          <form onSubmit={criar} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input value={form.usuNome} onChange={set("usuNome")} required placeholder="Nome" />
            <Input value={form.usuEmail} onChange={set("usuEmail")} required type="email" placeholder="E-mail" />
            <Select value={form.usuPerfil} onChange={set("usuPerfil")}>
              <option value="ENFERMEIRO">Enfermeiro</option>
              <option value="FARMACEUTICO">Farmacêutico</option>
              <option value="ADMINISTRADOR">Administrador</option>
            </Select>
            <Input value={form.senha} onChange={set("senha")} required type="password" placeholder="Senha inicial" />
            <Select className="sm:col-span-2" value={form.usuGrupoId} onChange={set("usuGrupoId")}>
              <option value="">Grupo de acesso (opcional)…</option>
              {grupos.map((g) => <option key={g.graId} value={g.graId}>{g.graNome}</option>)}
            </Select>
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">Adicionar</Btn>
              <Btn type="button" variant="ghost" onClick={() => setAbrirForm(false)}>Cancelar</Btn>
            </div>
          </form>
        </Card>
      )}

      <div className="mb-3">
        <SearchInput value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou e-mail…" />
      </div>

      {carregando ? (
        <SkeletonList rows={6} />
      ) : usuarios.length === 0 ? (
        <EmptyState Icone={UserCog} titulo="Nenhum usuário"
                    descricao="Cadastre os usuários e defina o perfil de acesso de cada um.">
          <Btn onClick={() => setAbrirForm(true)}><Plus size={14} strokeWidth={2.2} /> Novo usuário</Btn>
        </EmptyState>
      ) : (
      <>
      {/* Mobile: cartões empilhados */}
      <div className="space-y-2 sm:hidden">
        {filtrados.length === 0 ? (
          <p className="px-1 py-3 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
        ) : filtrados.map((u) => {
          const b = PERFIL_BADGE[u.usuPerfil] || {};
          return (
            <div key={u.usuId} className="flex items-center gap-3 rounded-[12px] border border-border bg-panel p-3 shadow-token">
              <span className="mono grid h-7 min-w-[28px] flex-none place-items-center rounded-md bg-panel2 px-1 text-[11px] font-bold text-dim">{u.usuId}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-text">{u.usuNome}</div>
                <div className="truncate text-[11.5px] text-dim">{u.usuEmail}</div>
              </div>
              <div className="flex flex-none flex-col items-end gap-1">
                <Badge cor={b.cor} bg={b.bg}>{PERFIL_ROTULO[u.usuPerfil] || u.usuPerfil}</Badge>
                <span className="text-[11px] font-semibold" style={{ color: u.usuAtivo ? "var(--ok)" : "var(--faint)" }}>{u.usuAtivo ? "ativo" : "inativo"}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop: tabela */}
      <Card className="hidden sm:block">
        <div className="grid grid-cols-[70px_1fr_1fr_130px_70px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>ID</span><span>Nome</span><span>E-mail</span><span>Perfil</span><span className="text-right">Ativo</span>
        </div>
        {filtrados.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
        ) : (
          filtrados.map((u) => {
            const b = PERFIL_BADGE[u.usuPerfil] || {};
            return (
              <div key={u.usuId}
                   className="grid grid-cols-[70px_1fr_1fr_130px_70px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0 hover:bg-panel2">
                <span className="mono font-bold text-text">{u.usuId}</span>
                <span className="truncate font-semibold text-text">{u.usuNome}</span>
                <span className="truncate text-dim">{u.usuEmail}</span>
                <span><Badge cor={b.cor} bg={b.bg}>{PERFIL_ROTULO[u.usuPerfil] || u.usuPerfil}</Badge></span>
                <span className="text-right" style={{ color: u.usuAtivo ? "var(--ok)" : "var(--faint)" }}>
                  {u.usuAtivo ? "✓" : "—"}
                </span>
              </div>
            );
          })
        )}
      </Card>
      </>
      )}
    </div>
  );
}
