import { useEffect, useMemo, useState } from "react";
import { Plus, Truck } from "lucide-react";
import api from "../../../api/client.js";
import { Btn, Card, EmptyState, Input, PageHeader, SearchInput, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";

export default function CadastroFornecedores() {
  const [fornecedores, setFornecedores] = useState([]);
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [busca, setBusca] = useState("");
  const [abrirForm, setAbrirForm] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  async function carregar() {
    try { setFornecedores((await api.get("/fornecedores")).data); }
    finally { setCarregando(false); }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function criar(e) {
    e.preventDefault();
    try {
      await api.post("/fornecedores", { forNome: nome, forCnpj: cnpj || null });
      setNome(""); setCnpj(""); setAbrirForm(false);
      await carregar();
      toast.success("Fornecedor adicionado.");
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Falha ao criar fornecedor.");
    }
  }

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return fornecedores;
    return fornecedores.filter(
      (f) => f.forNome.toLowerCase().includes(q) || (f.forCnpj || "").includes(q)
    );
  }, [fornecedores, busca]);

  return (
    <div>
      <PageHeader title="Fornecedores" subtitle={`${fornecedores.length} fornecedores cadastrados`}>
        <Btn onClick={() => setAbrirForm((v) => !v)}>
          <Plus size={14} strokeWidth={2.2} /> Novo fornecedor
        </Btn>
      </PageHeader>

      {abrirForm && (
        <Card className="mb-3 p-4">
          <form onSubmit={criar} className="flex flex-wrap items-center gap-2">
            <Input className="flex-1" value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome / Razão social" />
            <Input className="w-48" value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="CNPJ" />
            <Btn type="submit">Adicionar</Btn>
            <Btn type="button" variant="ghost" onClick={() => setAbrirForm(false)}>Cancelar</Btn>
          </form>
        </Card>
      )}

      <div className="mb-3">
        <SearchInput value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou CNPJ…" />
      </div>

      {carregando ? (
        <SkeletonList rows={5} />
      ) : fornecedores.length === 0 ? (
        <EmptyState Icone={Truck} titulo="Nenhum fornecedor"
                    descricao="Cadastre os fornecedores usados nas compras e nas notas fiscais.">
          <Btn onClick={() => setAbrirForm(true)}><Plus size={14} strokeWidth={2.2} /> Novo fornecedor</Btn>
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {filtrados.map((f) => (
            <Card key={f.forId} className="flex items-center justify-between p-3.5">
              <div className="flex items-center gap-3">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-lg"
                      style={{ color: "var(--accent)", background: "color-mix(in srgb, var(--accent) 14%, transparent)" }}>
                  <Truck size={17} strokeWidth={1.8} />
                </span>
                <span className="text-[13.5px] font-semibold text-text">{f.forNome}</span>
              </div>
              <span className="mono text-[12px] text-dim">{f.forCnpj || "—"}</span>
            </Card>
          ))}
          {filtrados.length === 0 && (
            <p className="px-1 py-2 text-[12.5px] text-dim">Nada encontrado para a busca.</p>
          )}
        </div>
      )}
    </div>
  );
}
