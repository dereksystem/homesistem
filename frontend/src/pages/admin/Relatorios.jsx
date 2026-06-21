import { useEffect, useState } from "react";
import api from "../../api/client.js";

const STATUS_ROTULO = {
  PEDIDO: "Aguardando", ENVIADO: "Em trânsito", ENTREGUE: "Entregue",
  CONFIRMADO: "Confirmado", CONFIRMADO_COM_FALTA: "Com falta", RECUSADO: "Recusado",
};

const ABAS = [
  { id: "requisicoes", rotulo: "Requisições" },
  { id: "entregas", rotulo: "Entregas" },
  { id: "movimentacoes", rotulo: "Movimentações" },
];

export default function Relatorios() {
  const [aba, setAba] = useState("requisicoes");

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-gray-800">Relatórios</h1>
      <div className="flex gap-2 border-b border-gray-200">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)}
                  className={`px-4 py-2 text-sm font-medium ${aba === a.id ? "border-b-2 border-brand-600 text-brand-700" : "text-gray-500"}`}>
            {a.rotulo}
          </button>
        ))}
      </div>
      {aba === "requisicoes" && <RelRequisicoes />}
      {aba === "entregas" && <RelEntregas />}
      {aba === "movimentacoes" && <RelMovimentacoes />}
    </div>
  );
}

function RelRequisicoes() {
  const [dados, setDados] = useState(null);
  useEffect(() => { api.get("/relatorios/requisicoes").then((r) => setDados(r.data)); }, []);
  if (!dados) return <p className="text-gray-500">Carregando…</p>;
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      <Card titulo="Total de requisições" valor={dados.total} />
      {Object.entries(dados.porStatus).map(([s, n]) => (
        <Card key={s} titulo={STATUS_ROTULO[s] || s} valor={n} />
      ))}
    </div>
  );
}

function RelEntregas() {
  const [linhas, setLinhas] = useState(null);
  useEffect(() => { api.get("/relatorios/entregas").then((r) => setLinhas(r.data)); }, []);
  if (!linhas) return <p className="text-gray-500">Carregando…</p>;
  if (linhas.length === 0) return <Vazio />;
  return (
    <Tabela cabecalho={["#", "Paciente", "Status", "Itens", "Com falta"]}>
      {linhas.map((e) => (
        <tr key={e.reqId} className="border-t border-gray-100">
          <td className="px-4 py-2">{e.reqId}</td>
          <td className="px-4 py-2 text-gray-800">{e.paciente}</td>
          <td className="px-4 py-2">
            <span className={e.status === "CONFIRMADO_COM_FALTA" ? "text-amber-700" : "text-green-700"}>
              {STATUS_ROTULO[e.status]}
            </span>
          </td>
          <td className="px-4 py-2">{e.itens}</td>
          <td className="px-4 py-2">{e.itensComFalta > 0 ? e.itensComFalta : "—"}</td>
        </tr>
      ))}
    </Tabela>
  );
}

function RelMovimentacoes() {
  const [linhas, setLinhas] = useState(null);
  const [tipo, setTipo] = useState("");
  useEffect(() => {
    api.get("/relatorios/movimentacoes", { params: tipo ? { tipo } : {} }).then((r) => setLinhas(r.data));
  }, [tipo]);
  return (
    <div className="space-y-3">
      <select value={tipo} onChange={(e) => setTipo(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
        <option value="">Todos os tipos</option>
        {["ENTRADA", "SAIDA", "TRANSFERENCIA", "BAIXA", "AJUSTE"].map((t) => <option key={t}>{t}</option>)}
      </select>
      {!linhas ? <p className="text-gray-500">Carregando…</p> : linhas.length === 0 ? <Vazio /> : (
        <Tabela cabecalho={["Tipo", "Produto", "Lote", "Qtd", "Origem→Destino", "Usuário", "Data"]}>
          {linhas.map((m) => (
            <tr key={m.movId} className="border-t border-gray-100">
              <td className="px-4 py-2 font-medium text-gray-700">{m.tipo}</td>
              <td className="px-4 py-2 text-gray-800">{m.produtoNome}</td>
              <td className="px-4 py-2 text-gray-600">{m.loteNumero}</td>
              <td className="px-4 py-2">{m.quantidade}</td>
              <td className="px-4 py-2 text-gray-600">{(m.origem || "—") + " → " + (m.destino || "—")}</td>
              <td className="px-4 py-2 text-gray-600">{m.usuario}</td>
              <td className="px-4 py-2 text-gray-500">{new Date(m.dataHora).toLocaleString("pt-BR")}</td>
            </tr>
          ))}
        </Tabela>
      )}
    </div>
  );
}

function Card({ titulo, valor }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <p className="text-sm text-gray-500">{titulo}</p>
      <p className="mt-1 text-3xl font-bold text-gray-800">{valor}</p>
    </div>
  );
}

function Tabela({ cabecalho, children }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-gray-500">
          <tr>{cabecalho.map((c) => <th key={c} className="px-4 py-2">{c}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Vazio() {
  return <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">Sem dados.</p>;
}
