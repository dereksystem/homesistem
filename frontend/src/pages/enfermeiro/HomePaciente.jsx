import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, ChevronRight, PackageX, ShoppingCart, User } from "lucide-react";
import api from "../../api/client.js";
import { usePaciente } from "../../patient/PatientContext.jsx";
import { Badge, statusReq } from "../../components/ui.jsx";

const SECAO = "mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-faint";

export default function HomePaciente() {
  const { paciente } = usePaciente();
  const [resumo, setResumo] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get(`/pacientes/${paciente.pacId}/resumo`)
      .then((r) => setResumo(r.data))
      .catch(() => setErro("Não foi possível carregar o resumo."));
  }, [paciente.pacId]);

  if (erro) return <div className="m-3.5 rounded-lg border border-danger bg-danger-bg p-3 text-sm text-danger">{erro}</div>;
  if (!resumo) return <p className="p-4 text-[12.5px] text-dim">Carregando…</p>;

  const baixo = resumo.estoqueBaixo.length;
  // O alerta VENCIDO_NA_CASA vai para a Coordenação; o enfermeiro só fica sabendo
  // por aqui. Sem este aviso, o vencido fica na casa até alguém abrir a tela por acaso.
  const vencidos = resumo.vencidos ?? 0;

  return (
    <div className="flex flex-col pb-5 animate-[fadein_.2s_ease]">
      {/* Hero do paciente */}
      <div className="mx-3.5 mt-3 rounded-[22px] p-[18px] text-white"
           style={{
             background: "linear-gradient(140deg, var(--deep), var(--accent))",
             boxShadow: "0 16px 32px -14px color-mix(in srgb, var(--accent) 60%, transparent)",
           }}>
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-bold tracking-[0.08em] opacity-75">PACIENTE EM ATENDIMENTO</span>
          <Link to="/perfil" className="rounded-[20px] bg-white/20 px-3 py-1.5 text-[11.5px] font-semibold">trocar</Link>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="grid h-[46px] w-[46px] place-items-center rounded-full bg-white/20">
            <User size={24} strokeWidth={1.7} />
          </span>
          <div>
            <div className="text-[19px] font-extrabold">{resumo.paciente.pacNome}</div>
            {resumo.paciente.pacDocumento && (
              <div className="mono mt-px text-[12px] opacity-80">{resumo.paciente.pacDocumento}</div>
            )}
          </div>
        </div>
      </div>

      {/* Medicamento vencido na casa — o enfermeiro é quem precisa separar */}
      {vencidos > 0 && (
        <Link to="/vencidos"
              className="mx-3.5 mt-[18px] flex items-center gap-3 rounded-[16px] border border-danger bg-danger-bg p-3.5">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-white/60 text-danger">
            <PackageX size={21} strokeWidth={1.7} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold text-danger">
              {vencidos} {vencidos === 1 ? "item vencido" : "itens vencidos"} nesta casa
            </div>
            <div className="mt-px text-[11.5px] text-danger">
              Separe o medicamento e confirme a retirada.
            </div>
          </div>
          <ChevronRight size={18} className="flex-none text-danger" />
        </Link>
      )}

      {/* Atalhos */}
      <div className="mx-3.5 mt-[18px]">
        <div className={SECAO}>Atalhos</div>
        <div className="grid grid-cols-2 gap-[11px]">
          <Link to="/estoque" className="rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
            <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-mint text-accent">
              <Boxes size={21} strokeWidth={1.7} />
            </span>
            <div className="mt-2.5 text-[13.5px] font-bold text-text">Estoque do paciente</div>
            <div className="mt-px text-[11.5px] text-dim">
              {baixo > 0 ? <><b className="text-warn">{baixo}</b> abaixo do mínimo</> : "em dia"}
            </div>
          </Link>
          <Link to="/pedidos/novo" className="rounded-[16px] border border-border bg-panel p-3.5 shadow-token">
            <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-mint text-accent">
              <ShoppingCart size={21} strokeWidth={1.7} />
            </span>
            <div className="mt-2.5 text-[13.5px] font-bold text-text">Realizar pedido</div>
            <div className="mt-px text-[11.5px] text-dim">à farmácia central</div>
          </Link>
        </div>
      </div>

      {/* Estoque baixo */}
      {baixo > 0 && (
        <div className="mx-3.5 mt-[18px]">
          <div className={SECAO}>Verificação de estoque</div>
          <div className="space-y-2">
            {resumo.estoqueBaixo.map((i) => (
              <div key={i.produtoId} className="rounded-[14px] border border-warn bg-warn-bg p-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-warn">{i.produtoNome}</span>
                  <span className="num text-warn">saldo {i.saldo} / mín {i.minimoSugerido}</span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-warn">Sugerido repor: {i.sugestaoRepor}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pedidos em aberto */}
      <div className="mx-3.5 mt-[18px]">
        <div className="mb-2 flex items-center justify-between">
          <span className={`${SECAO} mb-0`}>Pedidos em aberto</span>
          <Link to="/pedidos/historico" className="text-[11.5px] font-semibold text-accent">ver todos</Link>
        </div>
        {resumo.pedidosAbertos.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-border bg-panel p-5 text-center text-[12.5px] text-faint">
            Nenhum pedido em aberto.
          </div>
        ) : (
          <div className="space-y-2.5">
            {resumo.pedidosAbertos.map((p) => {
              const s = statusReq(p.status, p.urgencia);
              const receber = ["ENVIADO", "ENTREGUE"].includes(p.status);
              const conteudo = (
                <div className="rounded-[14px] border border-border bg-panel p-3.5 shadow-token"
                     style={{ borderLeft: `3px solid ${s.cor}` }}>
                  <div className="flex items-center justify-between">
                    <span className="mono text-[12.5px] font-bold text-text">#{p.reqId}</span>
                    <Badge cor={s.cor} bg={s.bg}>{s.label}</Badge>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-text">{p.itens} {p.itens === 1 ? "item" : "itens"}</span>
                    {receber && <span className="flex items-center text-[12px] font-semibold text-accent">Receber <ChevronRight size={15} /></span>}
                  </div>
                </div>
              );
              return receber
                ? <Link key={p.reqId} to={`/pedidos/receber/${p.reqId}`}>{conteudo}</Link>
                : <div key={p.reqId}>{conteudo}</div>;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
