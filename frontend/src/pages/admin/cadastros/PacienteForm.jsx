import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Trash2, UserPlus } from "lucide-react";
import api from "../../../api/client.js";
import { Btn, Card, ErrorMsg, IconBtn, Input, PageHeader, Select } from "../../../components/ui.jsx";
import EscalaEnfermeiro from "./EscalaEnfermeiro.jsx";
import PrescricaoPaciente from "./PrescricaoPaciente.jsx";
import EnviosPaciente from "./EnviosPaciente.jsx";
import PerdasPaciente from "./PerdasPaciente.jsx";
import KitPaciente from "./KitPaciente.jsx";
import { useParamEstado } from "../../../hooks/useParamEstado.js";

const ABAS = [
  { id: "principal", rotulo: "Principal" },
  { id: "enfermeiro", rotulo: "Enfermeiro" },
  { id: "prescricao", rotulo: "Prescrição" },
  { id: "kit", rotulo: "Kit" },
  { id: "envios", rotulo: "Envios" },
  { id: "perdas", rotulo: "Perdas" },
];

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

const VAZIO = {
  pacNome: "", pacDocumento: "", pacNascimento: "", pacResponsavel: "",
  pacTelefone1: "", pacTelefone2: "",
  logradouro: "", numero: "", bairro: "", cidade: "", uf: "", cep: "",
};

export default function PacienteForm({ pacId, onVoltar }) {
  const [id, setId] = useState(pacId); // vira número após o primeiro salvar
  // A aba fica na URL: dá para mandar o link já aberto na aba certa.
  const [aba, setAba] = useParamEstado("aba", "principal");
  const [form, setForm] = useState(VAZIO);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!pacId) return;
    api.get(`/pacientes/${pacId}`).then(({ data }) => {
      const end = (data.enderecos || []).find((e) => e.endTipo === "PRINCIPAL") || {};
      setForm({
        pacNome: data.pacNome || "",
        pacDocumento: data.pacDocumento || "",
        pacNascimento: data.pacNascimento || "",
        pacResponsavel: data.pacResponsavel || "",
        pacTelefone1: data.pacTelefone1 || "",
        pacTelefone2: data.pacTelefone2 || "",
        logradouro: end.endLogradouro || "",
        numero: end.endNumero || "",
        bairro: end.endBairro || "",
        cidade: end.endCidade || "",
        uf: end.endUf || "",
        cep: end.endCep || "",
      });
    }).catch(() => setErro("Falha ao carregar o paciente."));
  }, [pacId]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function salvar(e) {
    e?.preventDefault();
    setErro(""); setOk("");
    if (!form.pacNome.trim()) { setAba("principal"); return setErro("Informe o nome do paciente."); }
    setSalvando(true);
    const payload = {
      pacNome: form.pacNome,
      pacDocumento: form.pacDocumento || null,
      pacNascimento: form.pacNascimento || null,
      pacResponsavel: form.pacResponsavel || null,
      pacTelefone1: form.pacTelefone1 || null,
      pacTelefone2: form.pacTelefone2 || null,
      endereco: {
        logradouro: form.logradouro || null,
        numero: form.numero || null,
        bairro: form.bairro || null,
        cidade: form.cidade || null,
        uf: form.uf || null,
        cep: form.cep || null,
      },
    };
    try {
      if (id) {
        await api.put(`/pacientes/${id}`, payload);
      } else {
        const { data } = await api.post("/pacientes", payload);
        setId(data.pacId); // habilita a aba Enfermeiro
      }
      setOk("Paciente salvo.");
    } catch (e2) {
      setErro(e2.response?.data?.detail || "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <button onClick={onVoltar} className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-dim hover:text-text">
        <ArrowLeft size={15} /> Voltar para a lista
      </button>

      <PageHeader title={id ? "Editar paciente" : "Novo paciente"}
                  subtitle={form.pacNome || "Preencha os dados do paciente"}>
        <Btn onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</Btn>
      </PageHeader>

      <ErrorMsg>{erro}</ErrorMsg>
      {ok && <div className="mb-3 rounded-lg border border-ok p-3 text-sm text-ok" style={{ background: "color-mix(in srgb, var(--ok) 12%, transparent)" }}>{ok}</div>}

      {/* Abas */}
      <div className="mb-4 flex items-center gap-0.5 overflow-x-auto border-b border-border">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)}
                  className={`-mb-px whitespace-nowrap px-3.5 py-2 text-[12.5px] font-semibold transition ${
                    aba === a.id ? "border-b-2 border-accent text-accent" : "text-dim hover:text-text"
                  }`}>
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba === "principal" && <AbaPrincipal form={form} set={set} onSubmit={salvar} />}
      {aba === "enfermeiro" && <AbaEnfermeiro pacId={id} />}
      {aba === "prescricao" && (
        id
          ? <PrescricaoPaciente pacId={id} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o paciente na aba <b className="text-text">Principal</b> para lançar prescrições.</Card>
      )}
      {aba === "kit" && (
        id
          ? <KitPaciente pacId={id} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o paciente na aba <b className="text-text">Principal</b> para configurar kits.</Card>
      )}
      {aba === "envios" && (
        id
          ? <EnviosPaciente pacId={id} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o paciente na aba <b className="text-text">Principal</b> para ver as solicitações.</Card>
      )}
      {aba === "perdas" && (
        id
          ? <PerdasPaciente pacId={id} />
          : <Card className="p-6 text-center text-[12.5px] text-dim">Salve o paciente na aba <b className="text-text">Principal</b> para ver as perdas.</Card>
      )}
    </div>
  );
}

const Label = ({ children }) => (
  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-faint">{children}</label>
);

function AbaPrincipal({ form, set, onSubmit }) {
  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      <Card className="p-4">
        <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Dados pessoais</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label>Nome completo</Label><Input value={form.pacNome} onChange={set("pacNome")} required placeholder="Nome do paciente" /></div>
          <div><Label>CPF</Label><Input value={form.pacDocumento} onChange={set("pacDocumento")} placeholder="000.000.000-00" /></div>
          <div><Label>Data de nascimento</Label><Input type="date" value={form.pacNascimento} onChange={set("pacNascimento")} /></div>
          <div><Label>Responsável</Label><Input value={form.pacResponsavel} onChange={set("pacResponsavel")} placeholder="Nome do responsável" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Telefone 1</Label><Input value={form.pacTelefone1} onChange={set("pacTelefone1")} placeholder="(00) 00000-0000" /></div>
            <div><Label>Telefone 2</Label><Input value={form.pacTelefone2} onChange={set("pacTelefone2")} placeholder="(00) 00000-0000" /></div>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Endereço</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <div className="sm:col-span-4"><Label>Endereço</Label><Input value={form.logradouro} onChange={set("logradouro")} placeholder="Rua / Avenida" /></div>
          <div className="sm:col-span-2"><Label>Número</Label><Input value={form.numero} onChange={set("numero")} placeholder="nº" /></div>
          <div className="sm:col-span-2"><Label>CEP</Label><Input value={form.cep} onChange={set("cep")} placeholder="00000-000" /></div>
          <div className="sm:col-span-2"><Label>Bairro</Label><Input value={form.bairro} onChange={set("bairro")} placeholder="Bairro" /></div>
          <div className="sm:col-span-2"><Label>Cidade</Label><Input value={form.cidade} onChange={set("cidade")} placeholder="Cidade" /></div>
          <div className="sm:col-span-2 sm:col-start-1">
            <Label>Estado</Label>
            <Select value={form.uf} onChange={set("uf")}>
              <option value="">UF…</option>
              {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </div>
        </div>
      </Card>
    </form>
  );
}

function AbaEnfermeiro({ pacId }) {
  const [enfermeiros, setEnfermeiros] = useState([]);
  const [vinculos, setVinculos] = useState([]);
  const [usuarioId, setUsuarioId] = useState("");
  const [horario, setHorario] = useState("");
  const [erro, setErro] = useState("");

  const nomePorId = useMemo(
    () => Object.fromEntries(enfermeiros.map((e) => [e.usuId, e.usuNome])),
    [enfermeiros]
  );

  async function carregar() {
    const [u, v] = await Promise.all([
      api.get("/usuarios"),
      api.get(`/pacientes/${pacId}/tecnicos`),
    ]);
    setEnfermeiros(u.data.filter((x) => x.usuPerfil === "ENFERMEIRO"));
    setVinculos(v.data);
  }
  useEffect(() => {
    if (pacId) carregar().catch(() => setErro("Falha ao carregar enfermeiros."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacId]);

  if (!pacId) {
    return (
      <Card className="p-6 text-center text-[12.5px] text-dim">
        Salve o paciente na aba <b className="text-text">Principal</b> para então atribuir enfermeiros.
      </Card>
    );
  }

  async function vincular() {
    setErro("");
    if (!usuarioId) return;
    try {
      await api.post(`/pacientes/${pacId}/tecnicos`, {
        usuario_id: Number(usuarioId),
        horario: horario || null,
      });
      setUsuarioId(""); setHorario("");
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.detail || "Falha ao vincular.");
    }
  }

  async function remover(uid) {
    await api.delete(`/pacientes/${pacId}/tecnicos/${uid}`);
    await carregar();
  }

  // Enfermeiros ainda não vinculados.
  const jaVinculados = new Set(vinculos.map((v) => v.ptcUsuarioId));
  const disponiveis = enfermeiros.filter((e) => !jaVinculados.has(e.usuId));

  return (
    <div className="space-y-3.5">
      <ErrorMsg>{erro}</ErrorMsg>

      <Card className="p-4">
        <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-faint">Atribuir enfermeiro</div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <Label>Enfermeiro (grupo Enfermeiro)</Label>
            <Select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
              <option value="">Selecione…</option>
              {disponiveis.map((e) => <option key={e.usuId} value={e.usuId}>{e.usuNome}</option>)}
            </Select>
          </div>
          <div className="w-44">
            <Label>Horário / turno</Label>
            <Input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="ex.: 07h–19h" />
          </div>
          <Btn onClick={vincular} disabled={!usuarioId}>
            <UserPlus size={14} strokeWidth={2} /> Atribuir
          </Btn>
        </div>
        {disponiveis.length === 0 && enfermeiros.length > 0 && (
          <p className="mt-2 text-[11.5px] text-faint">Todos os enfermeiros já estão vinculados.</p>
        )}
      </Card>

      <Card>
        <div className="grid grid-cols-[1fr_160px_90px] border-b border-hair bg-panel2 px-4 py-[9px] text-[10.5px] font-bold uppercase tracking-[0.04em] text-faint">
          <span>Enfermeiro</span><span>Horário</span><span className="text-right">Ação</span>
        </div>
        {vinculos.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-dim">Nenhum enfermeiro atribuído.</p>
        ) : (
          vinculos.map((v) => (
            <div key={v.ptcId} className="grid grid-cols-[1fr_160px_90px] items-center border-b border-hair px-4 py-[10px] text-[12.5px] last:border-b-0">
              <span className="font-semibold text-text">{nomePorId[v.ptcUsuarioId] || `Usuário ${v.ptcUsuarioId}`}</span>
              <span className="text-dim">{v.ptcHorario || "—"}</span>
              <span className="flex justify-end">
                <IconBtn title="Remover" danger onClick={() => remover(v.ptcUsuarioId)}><Trash2 size={14} /></IconBtn>
              </span>
            </div>
          ))
        )}
      </Card>

      {/* Escala / calendário do enfermeiro */}
      <EscalaEnfermeiro pacId={pacId} vinculos={vinculos} nomePorId={nomePorId} />
    </div>
  );
}

