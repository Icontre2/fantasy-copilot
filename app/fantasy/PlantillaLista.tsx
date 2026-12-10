"use client";

import { useMemo, useState } from "react";
import { millions, signedMillions } from "./format";
import type { FilaMercado } from "./mercado-global";
import { useInformeMercado } from "./mercado-hooks";
import { Linea } from "./MercadoLaligaView";
import { PlayerImage } from "./PlayerImage";
import type { Player, PlayerWithProbability } from "./types";

/**
 * Toda tu plantilla, debajo del campo: valor, lo que sube o baja hoy, su racha y
 * la línea de los últimos 30 días. La trayectoria sale del informe de mercado de
 * LALIGA (`mercado-global.ts`); si aún no ha cargado, la lista sale igual con el
 * valor y sin tendencia.
 */
type Orden = "POSICION" | "HOY" | "VALOR";
const ORDENES: Array<{ id: Orden; label: string }> = [
  { id: "POSICION", label: "Posición" },
  { id: "HOY", label: "Hoy" },
  { id: "VALOR", label: "Valor" },
];
const PESO: Record<string, number> = { POR: 0, DEF: 1, MED: 2, DEL: 3 };
const ESTADO: Record<string, { texto: string; clase: string }> = {
  injured: { texto: "LES", clase: "bg-rose-500/20 text-rose-300" },
  suspended: { texto: "SAN", clase: "bg-rose-500/20 text-rose-300" },
  doubtful: { texto: "DUDA", clase: "bg-amber-400/20 text-amber-200" },
  out_of_league: { texto: "FUERA", clase: "bg-white/10 text-neutral-400" },
};

const tono = (x: number) => (x > 0 ? "text-emerald-400" : x < 0 ? "text-rose-400" : "text-neutral-500");

function racha(f: FilaMercado | undefined): string | null {
  if (!f || f.racha === 0) return null;
  const dias = Math.abs(f.racha);
  return `${f.racha > 0 ? "▲" : "▼"} ${dias} ${dias === 1 ? "día" : "días"}`;
}

export function PlantillaLista({ players, enOnce, onSelect }: { players: PlayerWithProbability[]; enOnce: Set<string>; onSelect: (p: Player) => void }) {
  const mercado = useInformeMercado();
  const [orden, setOrden] = useState<Orden>("POSICION");

  const filas = useMemo(() => {
    const conDatos = players.map((p) => ({ p, f: mercado?.filas.get(p.id) }));
    return conDatos.sort((a, b) => {
      if (orden === "HOY") return (b.f?.hoy ?? 0) - (a.f?.hoy ?? 0);
      if (orden === "VALOR") return b.p.marketValue - a.p.marketValue;
      return (PESO[a.p.position] ?? 9) - (PESO[b.p.position] ?? 9) || b.p.marketValue - a.p.marketValue;
    });
  }, [players, mercado, orden]);

  const total = players.reduce((s, p) => s + (p.marketValue || 0), 0);
  const hoy = mercado ? players.reduce((s, p) => s + (mercado.filas.get(p.id)?.hoy ?? 0), 0) : null;

  return <section className="space-y-3">
    <div className="flex items-end justify-between gap-3 px-1">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#a78bfa]">Tu plantilla · {players.length}</p>
        <p className="text-sm text-neutral-400">Vale <b className="text-white">{millions(total)}</b>{hoy !== null && <> · hoy <b className={tono(hoy)}>{signedMillions(hoy)}</b></>}</p>
      </div>
      <div className="flex gap-1 rounded-xl bg-white/[.05] p-1">
        {ORDENES.map((o) => <button key={o.id} type="button" onClick={() => setOrden(o.id)} aria-pressed={orden === o.id} className={`min-h-8 rounded-lg px-2.5 text-[11px] font-bold ${orden === o.id ? "bg-white/15 text-white" : "text-neutral-500"}`}>{o.label}</button>)}
      </div>
    </div>

    <ol className="ll-stagger divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
      {filas.map(({ p, f }) => {
        const estado = ESTADO[p.status];
        const r = racha(f);
        return <li key={p.id}>
          <button type="button" onClick={() => onSelect(p)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
            <PlayerImage player={p} size={40}/>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-white">{p.name}</span>
                {enOnce.has(p.id) && <span className="shrink-0 rounded-full bg-[#7c3aed]/25 px-1.5 py-px text-[9px] font-bold text-[#c4b5fd]">ONCE</span>}
                {estado && <span className={`shrink-0 rounded-full px-1.5 py-px text-[9px] font-bold ${estado.clase}`}>{estado.texto}</span>}
              </span>
              <span className="block truncate text-[11px] text-neutral-500">
                {p.position} · {p.team}
                {r && <span className={`ml-1.5 font-semibold ${f!.racha > 0 ? "text-emerald-400/80" : "text-rose-400/80"}`}>{r}</span>}
              </span>
            </span>
            {f && <Linea valores={f.linea}/>}
            <span className="flex w-[74px] shrink-0 flex-col items-end text-right text-[11px] leading-4 tabular-nums">
              <b className="text-sm text-white">{millions(p.marketValue)}</b>
              {f ? <span className={tono(f.hoy)}>{signedMillions(f.hoy)}</span> : <span className="text-neutral-600">—</span>}
            </span>
          </button>
        </li>;
      })}
    </ol>
    <p className="px-1 text-[11px] leading-4 text-neutral-500">
      Valor de hoy, lo que ganó o perdió en el último cambio de mercado, los días seguidos que lleva subiendo (▲) o bajando (▼) y su línea de los últimos 30 días.
    </p>
  </section>;
}
