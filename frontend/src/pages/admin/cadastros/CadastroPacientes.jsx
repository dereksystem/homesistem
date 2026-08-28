import { useEffect, useMemo, useState } from "react";
import { Plus, Users } from "lucide-react";
import api from "../../../api/client.js";
import { Badge, Btn, Card, EmptyState, PageHeader, SearchInput, SkeletonList } from "../../../components/ui.jsx";
import { useToast } from "../../../components/Toast.jsx";
import PacienteForm from "./PacienteForm.jsx";

const iniciais = (nome) =>
  (nome || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export function idade(nascimento) {
  if (!nascimento) return null;
  const n = new Date(nascimento + "T00:00:00");
  const hoje = new Date();
  let a = hoje.getFullYear() - n.getFullYear();
  const m = hoje.getMonth() - n.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < n.getDate())) a--;
  return a;
}

const FILTROS = [
  { id: "ativos", rotulo: "Ativos" },
  { id: "todos", rotulo: "Todos" },
  { id: "inativos", rotulo: "Inativos" },
];

export default function CadastroPacientes() {
  const [pacientes, setPacientes] = useState([]);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("ativos");
  const [view, setView] = useState({ mode: "lista" }); // ou { mode: "form", pacId }
  const [carregando, setCarregando] = useState(true);
  const toast = useToast();

  async function carregar() {
    try { setPacientes((await api.get("/pacientes")).data); }
    finally { setCarregando(false); }
  }
  useEffect(() => {
    carregar().catch(() => toast.error("Falha ao carregar pacientes."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return pacientes
      .filter((p) => (filtro === "ativos" ? p.pacAtivo : filtro === "inativos" ? !p.pacAtivo : true))
      .filter((p) =>
        !q || p.pacNome.toLowerCase().includes(q) ||
        (p.pacDocumento || "").includes(q) ||
        (p.pacResponsavel || "").toLowerCase().includes(q)
      );
  }, [pacientes, busca, filtro]);

  if (view.mode === "form") {
    return (
      <PacienteForm
        pacId={view.pacId}
        onVoltar={async () => { await carregar().catch(() => {}); setView({ mode: "lista" }); }}
      />
    );
  }

  return (
    <div>
      <PageHeader title="Pacientes" subtitle={`${pacientes.filter((p) => p.pacAtivo).length} pacientes ativos`}>
        <Btn onClick={() => setView({ mode: "form", pacId: null })}>
          <Plus size={14} strokeWidth={2.2} /> Novo paciente
        </Btn>
      </PageHeader>

      <div className="mb-3 flex items-center gap-2">
        <SearchInput className="flex-1" value={busca} onChange={(e) => setBusca(e.target.value)}
                     placeholder="Buscar por nome, CPF ou responsável…" />
        <div className="flex overflow-hidden rounded-lg border border-border bg-panel text-[11.5px] font-semibold">
          {FILTROS.map((f, i) => (
            <button key={f.id} onClick={() => setFiltro(f.id)}
                    className={`px-3 py-[7px] transition ${i > 0 ? "border-l border-border" : ""}`}
                    style={filtro === f.id ? { background: "var(--accent)", color: "#fff" } : { color: "var(--dim)" }}>
              {f.rotulo}
            </button>
          ))}
        </div>
      </div>

      {carregando ? (
        <SkeletonList rows={7} />
      ) : pacientes.length === 0 ? (
        <EmptyState Icone={Users} titulo="Nenhum paciente"
                    descricao="Cadastre o primeiro paciente — a Casa (almoxarifado) é criada automaticamente.">
          <Btn onClick={() => setView({ mode: "form", pacId: null })}><Plus size={14} strokeWidth={2.2} /> Novo paciente</Btn>
        </EmptyState>
      ) : (
      <>
      {/* Mobile: cartões empilhados */}
      <div className="space-y-2 sm:hidden">
        {filtrados.length === 0 ? (
          <p className="px-1 py-3 text-[12.5px] text-dim">Nada encontrado para a busca/filtro.</p>
        ) : filtrados.map((p) => {
          const id = idade(p.pacNascimento);
          return (
            <button key={p.pacId} onClick={() => setView({ mode: "form", pacId: p.pacId })}
                    className="flex w-full items-center gap-3 rounded-[12px] border border-border bg-panel p-3 text-left shadow-token">
              <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full text-[12px] font-bold"
                    style={{ color: "var(--accent)", background: "color-mix(in srgb, var(--accent) 14%, transparent)" }}>
                {iniciais(p.pacNome)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-text">{p.pacNome}</div>
                <div className="truncate text-[11.5px] text-dim">
                  {[id != null ? `${id} anos` : null, p.pacDocumento, p.pacTelefone1].filter(Boolean).join(" · ") || "—"}
                </div>
              </div>
              {p.pacAtivo
                ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
                : <Badge cor="var(--dim)" bg="var(--panel3)">INATIVO</Badge>}
            </button>
          );
        })}
      </div>

      {/* Desktop: tabela */}
      <Card className="hidden sm:block">
        <div className="grid grid-cols-[1fr_140px_140px_160px_90px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Paciente</span><span>CPF</span><span>Telefone</span><span>Responsável</span><span className="text-right">Status</span>
        </div>
        {filtrados.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nada encontrado para a busca/filtro.</p>
        ) : (
          filtrados.map((p) => {
            const id = idade(p.pacNascimento);
            return (
              <button key={p.pacId} onClick={() => setView({ mode: "form", pacId: p.pacId })}
                      className="grid w-full grid-cols-[1fr_140px_140px_160px_90px] items-center border-b border-hair px-4 py-[10px] text-left text-[12.5px] last:border-b-0 hover:bg-panel2">
                <span className="flex items-center gap-2.5">
                  <span className="grid h-[30px] w-[30px] flex-none place-items-center rounded-full text-[12px] font-bold"
                        style={{ color: "var(--accent)", background: "color-mix(in srgb, var(--accent) 14%, transparent)" }}>
                    {iniciais(p.pacNome)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-text">{p.pacNome}</span>
                    {id != null && <span className="block text-[11px] text-faint">{id} anos</span>}
                  </span>
                </span>
                <span className="mono text-dim">{p.pacDocumento || "—"}</span>
                <span className="mono text-dim">{p.pacTelefone1 || "—"}</span>
                <span className="truncate text-dim">{p.pacResponsavel || "—"}</span>
                <span className="text-right">
                  {p.pacAtivo
                    ? <Badge cor="var(--ok)" bg="color-mix(in srgb, var(--ok) 14%, transparent)">ATIVO</Badge>
                    : <Badge cor="var(--dim)" bg="var(--panel3)">INATIVO</Badge>}
                </span>
              </button>
            );
          })
        )}
      </Card>
      </>
      )}
    </div>
  );
}
