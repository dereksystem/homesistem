import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, Search } from "lucide-react";
import { areasVisiveis } from "../menu.js";

// Junta os ids dos grupos (área/seção) cujo ramo contém o pathname atual,
// para começarem abertos.
function idsAbertosPara(areas, pathname) {
  const ids = new Set();
  const contem = (node) =>
    node.itens ? node.itens.some(contem) : pathname === node.to || pathname.startsWith(node.to + "/");
  const visita = (node) => {
    if (!node.itens) return;
    if (node.itens.some(contem) && node.id) ids.add(node.id);
    node.itens.forEach(visita);
  };
  areas.forEach(visita);
  return ids;
}

// Sidebar enxuta: seções (e subseções) recolhíveis; só o ramo da tela atual abre.
// `onNavigate` é chamado ao clicar num link (usado para fechar o drawer no mobile).
export default function Sidebar({ usuario, onNavigate, className = "" }) {
  const { pathname } = useLocation();
  const areas = areasVisiveis(usuario?.modulos);
  const [abertas, setAbertas] = useState(() => idsAbertosPara(areas, pathname));
  const alternar = (id) =>
    setAbertas((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const linkBase = "mb-px flex items-center gap-2.5 rounded-[7px] px-2.5 h-[33px] text-[13px] transition";
  const linkClasse = ({ isActive }) =>
    `${linkBase} ${isActive ? "bg-mint text-accent font-semibold" : "font-medium text-dim hover:bg-panel3 hover:text-text"}`;

  // Renderiza uma folha (link) ou um grupo recolhível (recursivo).
  const renderNo = (node, nivel) => {
    if (!node.itens) {
      return (
        <NavLink key={node.to} to={node.to} end={node.fim} className={linkClasse} onClick={onNavigate}>
          <node.Icone size={16} strokeWidth={1.8} className="shrink-0" />
          {node.rotulo}
        </NavLink>
      );
    }
    const aberta = abertas.has(node.id);
    return (
      <div key={node.id} className="flex flex-col gap-px">
        <button
          onClick={() => alternar(node.id)}
          className={`mb-px flex h-[33px] items-center gap-2.5 rounded-[7px] px-2.5 transition hover:bg-panel3 ${
            nivel === 0 ? "text-[13px] font-semibold text-text" : "text-[12.5px] font-semibold text-dim"
          }`}
        >
          <node.Icone size={nivel === 0 ? 17 : 16} strokeWidth={1.8} className="shrink-0 text-dim" />
          <span className="flex-1 text-left">{node.rotulo}</span>
          <ChevronDown size={15} className={`text-faint transition-transform ${aberta ? "" : "-rotate-90"}`} />
        </button>
        {aberta && (
          <div className="mb-1 ml-[15px] flex flex-col gap-px border-l border-hair pl-2">
            {node.itens.map((filho) => renderNo(filho, nivel + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className={`${className} h-full w-[214px] flex-none flex-col border-r border-hair bg-sidebar px-3 pb-2.5 pt-3`}>
      <button
        onClick={() => { onNavigate?.(); window.dispatchEvent(new Event("homecare:cmdk")); }}
        className="mb-2.5 flex h-[34px] w-full items-center gap-2 rounded-lg border border-border bg-panel2 px-2.5 text-[12.5px] text-faint transition hover:border-accent"
      >
        <Search size={15} strokeWidth={1.8} />
        <span className="flex-1 text-left">Buscar…</span>
        <kbd className="rounded border border-border bg-panel px-1.5 py-0.5 text-[10px] font-semibold">Ctrl K</kbd>
      </button>

      <nav className="flex flex-1 flex-col gap-px overflow-y-auto">
        {areas.map((area) => renderNo(area, 0))}
      </nav>
    </aside>
  );
}
