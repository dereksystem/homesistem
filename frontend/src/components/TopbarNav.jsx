import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, Search } from "lucide-react";
import { areasVisiveis } from "../menu.js";

// Barra de navegação no topo: links diretos + menus suspensos por área.
export default function TopbarNav({ usuario }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const areas = areasVisiveis(usuario?.modulos);
  const [aberta, setAberta] = useState(null); // id da área com dropdown aberto
  const ref = useRef(null);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e) => ref.current && !ref.current.contains(e.target) && setAberta(null);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberta]);

  const ativa = (area) =>
    area.itens ? area.itens.some((i) => pathname.startsWith(i.to)) : pathname === area.to;

  const base = "flex h-[30px] items-center gap-1.5 rounded-[7px] px-3 text-[13px] transition";

  return (
    <div ref={ref} className="flex h-[46px] flex-none items-center justify-between border-b border-hair bg-sidebar px-3">
      <nav className="flex items-center gap-0.5">
        {areas.map((area) =>
          area.itens ? (
            <div key={area.id} className="relative">
              <button
                onClick={() => setAberta((a) => (a === area.id ? null : area.id))}
                className={`${base} ${ativa(area) || aberta === area.id ? "bg-mint font-semibold text-accent" : "font-medium text-dim hover:bg-panel3 hover:text-text"}`}
              >
                <area.Icone size={16} strokeWidth={1.8} />
                {area.rotulo}
                <ChevronDown size={14} className={`transition-transform ${aberta === area.id ? "rotate-180" : ""}`} />
              </button>
              {aberta === area.id && (
                <div className="absolute left-0 top-[38px] z-50 w-[236px] overflow-hidden rounded-[10px] border border-border bg-panel py-1 shadow-token">
                  {area.itens.map((item) =>
                    item.itens ? (
                      <div key={item.id} className="mt-0.5">
                        <div className="flex items-center gap-1.5 px-3 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.07em] text-faint">
                          <item.Icone size={12} strokeWidth={2} /> {item.rotulo}
                        </div>
                        {item.itens.map((sub) => (
                          <ItemMenu key={sub.to} item={sub} pathname={pathname} indentado
                                    onIr={() => { setAberta(null); navigate(sub.to); }} />
                        ))}
                      </div>
                    ) : (
                      <ItemMenu key={item.to} item={item} pathname={pathname}
                                onIr={() => { setAberta(null); navigate(item.to); }} />
                    )
                  )}
                </div>
              )}
            </div>
          ) : (
            <NavLink
              key={area.id}
              to={area.to}
              end={area.fim}
              className={({ isActive }) =>
                `${base} ${isActive ? "bg-mint font-semibold text-accent" : "font-medium text-dim hover:bg-panel3 hover:text-text"}`}
            >
              <area.Icone size={16} strokeWidth={1.8} />
              {area.rotulo}
            </NavLink>
          )
        )}
      </nav>

      <div className="flex items-center gap-2">
        <button
          onClick={() => window.dispatchEvent(new Event("homecare:cmdk"))}
          title="Buscar (Ctrl+K)"
          className="flex h-[30px] items-center gap-2 rounded-[7px] border border-border bg-panel2 px-2.5 text-[12px] text-faint transition hover:border-accent"
        >
          <Search size={14} strokeWidth={1.8} />
          <kbd className="rounded border border-border bg-panel px-1 py-0.5 text-[10px] font-semibold">Ctrl K</kbd>
        </button>
      </div>
    </div>
  );
}

function ItemMenu({ item, pathname, indentado, onIr }) {
  const ativo = pathname === item.to || pathname.startsWith(item.to + "/");
  return (
    <button
      onClick={onIr}
      className={`flex w-full items-center gap-2.5 py-2 pr-3 text-left text-[13px] transition ${indentado ? "pl-7" : "pl-3"} ${
        ativo ? "bg-mint font-semibold text-accent" : "text-text hover:bg-panel2"
      }`}
    >
      <item.Icone size={16} strokeWidth={1.8} className={ativo ? "text-accent" : "text-dim"} />
      {item.rotulo}
    </button>
  );
}
