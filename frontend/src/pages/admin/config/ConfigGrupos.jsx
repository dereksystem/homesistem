import { useEffect, useState } from "react";
import api from "../../../api/client.js";
import { Trash2 } from "lucide-react";
import { Btn, Card, IconBtn, Input, PageHeader } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

const ROTULO = {
  painel: "Painel", cadastro: "Cadastro", estoque: "Estoque",
  movimentacao: "Movimentação", relatorios: "Relatórios", configuracoes: "Configurações",
};

export default function ConfigGrupos() {
  const [grupos, setGrupos] = useState([]);
  const [modulosDisp, setModulosDisp] = useState([]);
  const [nome, setNome] = useState("");
  const [selec, setSelec] = useState([]);
  const toast = useToast();

  async function carregar() {
    const [g, m] = await Promise.all([
      api.get("/grupos-acesso"),
      api.get("/grupos-acesso/modulos"),
    ]);
    setGrupos(g.data);
    setModulosDisp(m.data);
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(m) {
    setSelec((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  }

  async function criar(e) {
    e.preventDefault();
    try {
      await api.post("/grupos-acesso", { graNome: nome, modulos: selec });
      setNome(""); setSelec([]);
      await carregar();
      toast.success("Grupo criado.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao criar grupo.");
    }
  }

  async function remover(id) {
    try { await api.delete(`/grupos-acesso/${id}`); await carregar(); toast.success("Grupo removido."); }
    catch (e) { toast.error(e.response?.data?.detail || "Falha ao remover."); }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Grupos de acesso" subtitle="Define quais módulos do painel cada grupo enxerga" />

      <Card className="mb-4 p-4">
        <form onSubmit={criar} className="space-y-3">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome do grupo" />
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {modulosDisp.map((m) => (
              <label key={m} className="flex items-center gap-2 text-[12.5px] text-text">
                <input type="checkbox" className="accent-[var(--accent)]" checked={selec.includes(m)} onChange={() => toggle(m)} />
                {ROTULO[m] || m}
              </label>
            ))}
          </div>
          <Btn type="submit">Criar grupo</Btn>
        </form>
      </Card>

      <div className="space-y-2">
        {grupos.length === 0 ? (
          <Card className="p-4 text-[12.5px] text-dim">Nenhum grupo cadastrado.</Card>
        ) : (
          grupos.map((g) => (
            <Card key={g.graId} className="flex items-center justify-between p-4">
              <div>
                <p className="text-[13.5px] font-bold text-text">{g.graNome}</p>
                <p className="text-[11.5px] text-dim">
                  {g.modulos.map((m) => ROTULO[m] || m).join(", ") || "nenhum módulo"}
                </p>
              </div>
              <IconBtn title="Remover" danger onClick={() => remover(g.graId)}><Trash2 size={14} /></IconBtn>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
