"use client";

import { useMemo, useState } from "react";
import { Search, TrendingDown, TrendingUp } from "lucide-react";
import { millions, percent, signedMillions } from "./format";
import type { FilaMercado, InformeMercado } from "./mercado-global";
import { useMiLiga } from "./mercado-hooks";
import { aJugador, Linea } from "./MercadoLaligaView";
import { PlayerDetails } from "./PlayerDetails";
import { PlayerImage } from "./PlayerImage";
import type { Player } from "./types";
import { Empty, Spinner } from "./ui";

/**
 * Quién sube y quién baja HOY entre los jugadores de tu liga — de los rivales y,
 * si quieres, también los tuyos.
 *
 * Antes salía de Alertas, que solo descarga el histórico de los jugadores cerca
 * de su cláusula: faltaban muchísimos. Ahora sale del informe de mercado de
 * LALIGA (`mercado-global.ts`), que tiene a TODOS, cruzado con las plantillas
 * de tu liga.
 */
type Orden = "EUROS" | "PORCENTAJE";
type Posicion = "TODAS" | FilaMercado["position"];

export function RisersView({ data, leagueId }: { data: InformeMercado; leagueId: string }) {
  const { duenos, cargado } = useMiLiga(leagueId);
  const [orden, setOrden] = useState<Orden>("EUROS");
  const [lado, setLado] = useState<"sube" | "baja">("sube");
  const [posicion, setPosicion] = useState<Posicion>("TODAS");
  const [incluirMios, setIncluirMios] = useState(false);
  const [rival, setRival] = useState<string>("TODOS");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Player | null>(null);

  const rivales = useMemo(() => [...new Set([...duenos.values()].filter((d) => !d.mio).map((d) => d.nombre))].sort((a, b) => a.localeCompare(b, "es")), [duenos]);

  const filas = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("es");
    const valor = (f: FilaMercado) => (orden === "EUROS" ? f.hoy : f.hoyPct);
    return data.filas
      .filter((f) => {
        const d = duenos.get(f.id);
        if (!d || (d.mio && !incluirMios)) return false;
        if (rival !== "TODOS" && d.nombre !== rival) return false;
        if (posicion !== "TODAS" && f.position !== posicion) return false;
        if (q && !`${f.name} ${f.team} ${d.nombre}`.toLocaleLowerCase("es").includes(q)) return false;
        return lado === "sube" ? f.hoy > 0 : f.hoy < 0;
      })
      .sort((a, b) => (lado === "sube" ? valor(b) - valor(a) : valor(a) - valor(b)));
  }, [data.filas, duenos, incluirMios, rival, posicion, query, lado, orden]);

  const total = useMemo(() => {
    let suben = 0, bajan = 0;
    for (const f of data.filas) { const d = duenos.get(f.id); if (!d || d.mio) continue; if (f.hoy > 0) suben += 1; if (f.hoy < 0) bajan += 1; }
    return { suben, bajan };
  }, [data.filas, duenos]);

  if (!cargado) return <Spinner label="Cruzando con las plantillas de tu liga…" />;
  if (duenos.size === 0) return <Empty>No se pudieron leer las plantillas de tu liga. Vuelve a intentarlo en un momento.</Empty>;

  return <div className="space-y-4">
    <section className="glass-strong rounded-[28px] p-5 text-white">
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#a78bfa]">Tu liga · cambio del {new Date(`${data.fecha}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</p>
      <h2 className="mt-1 text-2xl font-bold tracking-tight">Subidas de los rivales</h2>
      <p className="mt-1 text-xs text-neutral-400">Todos los jugadores de las plantillas de tu liga, no solo los vigilados.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-white/[.05] py-2"><p className="text-xl font-black tabular-nums text-emerald-400">{total.suben}</p><p className="text-[10px] text-neutral-500">suben hoy</p></div>
        <div className="rounded-2xl bg-white/[.05] py-2"><p className="text-xl font-black tabular-nums text-rose-400">{total.bajan}</p><p className="text-[10px] text-neutral-500">bajan hoy</p></div>
      </div>
    </section>

    <label className="flex min-h-11 items-center gap-2 rounded-2xl glass px-4 text-neutral-500"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar jugador, equipo o manager…" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-neutral-600"/></label>

    <div className="grid grid-cols-2 gap-1 rounded-2xl glass p-1">
      <button type="button" onClick={() => setLado("sube")} aria-pressed={lado === "sube"} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold ${lado === "sube" ? "bg-emerald-500/15 text-emerald-300" : "text-neutral-500"}`}><TrendingUp size={16}/>Suben</button>
      <button type="button" onClick={() => setLado("baja")} aria-pressed={lado === "baja"} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold ${lado === "baja" ? "bg-rose-500/15 text-rose-300" : "text-neutral-500"}`}><TrendingDown size={16}/>Bajan</button>
    </div>

    <div className="flex flex-wrap gap-2">
      {(["TODAS", "POR", "DEF", "MED", "DEL"] as Posicion[]).map((p) => <button key={p} type="button" onClick={() => setPosicion(p)} aria-pressed={posicion === p} className={`min-h-9 grow rounded-xl px-2 text-xs font-bold ${posicion === p ? "bg-white/15 text-white" : "glass text-neutral-500"}`}>{p === "TODAS" ? "Todas" : p}</button>)}
      {(["EUROS", "PORCENTAJE"] as Orden[]).map((o) => <button key={o} type="button" onClick={() => setOrden(o)} aria-pressed={orden === o} className={`min-h-9 grow rounded-xl px-2 text-xs font-bold ${orden === o ? "bg-[#7c3aed] text-white" : "glass text-neutral-500"}`}>{o === "EUROS" ? "€ / día" : "% / día"}</button>)}
    </div>

    <div className="flex gap-2">
      <select value={rival} onChange={(e) => setRival(e.target.value)} className="min-h-10 flex-1 rounded-xl border border-white/8 bg-[#121214] px-3 text-sm font-semibold text-white outline-none">
        <option value="TODOS">Todos los rivales</option>
        {rivales.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <button type="button" onClick={() => setIncluirMios((v) => !v)} aria-pressed={incluirMios} className={`min-h-10 rounded-xl px-3 text-xs font-bold ${incluirMios ? "bg-[#7c3aed]/25 text-[#c4b5fd]" : "glass text-neutral-500"}`}>Incluir los míos</button>
    </div>

    {filas.length === 0 ? <Empty>Ningún jugador con este criterio.</Empty> :
      <ol className="ll-stagger divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
        {filas.map((f, i) => {
          const d = duenos.get(f.id)!;
          return <li key={f.id}><button type="button" onClick={() => setSelected(aJugador(f))} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
            <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-neutral-600">{i + 1}</span>
            <PlayerImage player={aJugador(f)} size={38}/>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-white">{f.name}</span>
              <span className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">{f.position} · {f.team}<span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${d.mio ? "bg-[#7c3aed]/25 text-[#c4b5fd]" : "bg-white/8 text-neutral-300"}`}>{d.nombre}</span></span>
            </span>
            <Linea valores={f.linea}/>
            <span className="flex flex-col items-end text-right text-[11px] leading-4 tabular-nums">
              <b className={`text-sm ${f.hoy > 0 ? "text-emerald-400" : "text-rose-400"}`}>{orden === "EUROS" ? signedMillions(f.hoy) : percent(f.hoyPct, 2)}</b>
              <span className="text-neutral-500">{orden === "EUROS" ? percent(f.hoyPct, 1) : signedMillions(f.hoy)} · {millions(f.valor)}</span>
            </span>
          </button></li>;
        })}
      </ol>}
    <p className="px-1 text-[11px] leading-4 text-neutral-500">Lo ganado o perdido en el último cambio de mercado de LALIGA, de cada jugador con dueño en tu liga. {filas.length} en la lista.</p>
    {selected ? <PlayerDetails player={selected} onClose={() => setSelected(null)}/> : null}
  </div>;
}
