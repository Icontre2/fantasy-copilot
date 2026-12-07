"use client";

import { useEffect, useMemo, useState } from "react";
import { Gem, Search, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { getCacheado } from "./api";
import { millions, percent, signedMillions } from "./format";
import type { FilaMercado, InformeMercado, Prevision } from "./mercado-global";
import { PlayerDetails } from "./PlayerDetails";
import { PlayerImage } from "./PlayerImage";
import type { DashboardResponse, MarketResponse, Player, TeamsResponse } from "./types";
import { Empty } from "./ui";

/**
 * El mercado de LALIGA entero —no solo tu liga—, cruzado con tu liga: de cada
 * jugador se dice si es tuyo, de qué rival o si está libre, y si hoy sale en tu
 * mercado. Los cálculos están en `mercado-global.ts`.
 */

type Pestana = "hoy" | "manana" | "semana" | "rachas" | "maximos" | "chollo" | "equipos";
const PESTANAS: Array<{ id: Pestana; label: string }> = [
  { id: "hoy", label: "Hoy" },
  { id: "manana", label: "Mañana" },
  { id: "semana", label: "7 días" },
  { id: "rachas", label: "Rachas" },
  { id: "maximos", label: "Máximos" },
  { id: "chollo", label: "Chollo" },
  { id: "equipos", label: "Equipos" },
];
type Posicion = "TODAS" | FilaMercado["position"];
const POSICIONES: Posicion[] = ["TODAS", "POR", "DEF", "MED", "DEL"];
const TOP = 25;

type Dueno = { nombre: string; mio: boolean };

const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const fechaCorta = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const tono = (x: number) => (x > 0 ? "text-emerald-400" : x < 0 ? "text-rose-400" : "text-neutral-500");

function aJugador(f: FilaMercado): Player {
  return { id: f.id, name: f.name, team: f.team, teamId: f.teamId, position: f.position, marketValue: f.valor, points: f.points, averagePoints: f.averagePoints, status: f.status as Player["status"], image: f.image };
}

/** Quién tiene a cada jugador en tu liga y quién sale hoy en tu mercado. Si falla, la pantalla sigue sin ello. */
function useMiLiga(leagueId: string) {
  const [duenos, setDuenos] = useState<Map<string, Dueno>>(new Map());
  const [enMercado, setEnMercado] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelado = false;
    const id = encodeURIComponent(leagueId);
    Promise.all([
      getCacheado<TeamsResponse>(`/api/fantasy/leagues/${id}/teams`),
      getCacheado<DashboardResponse>(`/api/fantasy/leagues/${id}/dashboard`).catch(() => null),
    ]).then(([teams, dash]) => {
      if (cancelado) return;
      const mapa = new Map<string, Dueno>();
      for (const t of Array.isArray(teams.teams) ? teams.teams : []) {
        const mio = dash?.me?.manager.id === t.manager.id;
        for (const p of t.players) mapa.set(p.id, { nombre: mio ? "Tuyo" : t.manager.name, mio });
      }
      setDuenos(mapa);
    }).catch(() => undefined);
    getCacheado<MarketResponse>(`/api/fantasy/leagues/${id}/market`)
      .then((m) => { if (!cancelado) setEnMercado(new Set((m.market ?? []).map((e) => e.player.id))); })
      .catch(() => undefined);
    return () => { cancelado = true; };
  }, [leagueId]);
  return { duenos, enMercado };
}

export function MercadoLaligaView({ data, leagueId }: { data: InformeMercado; leagueId: string }) {
  const [pestana, setPestana] = useState<Pestana>("hoy");
  const [lado, setLado] = useState<"sube" | "baja">("sube");
  const [posicion, setPosicion] = useState<Posicion>("TODAS");
  const [query, setQuery] = useState("");
  const [soloLibres, setSoloLibres] = useState(false);
  const [selected, setSelected] = useState<Player | null>(null);
  const { duenos, enMercado } = useMiLiga(leagueId);

  const porId = useMemo(() => new Map(data.filas.map((f) => [f.id, f])), [data.filas]);
  const filtrar = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("es");
    return (f: FilaMercado) =>
      (posicion === "TODAS" || f.position === posicion) &&
      (!soloLibres || !duenos.has(f.id)) &&
      (!q || f.name.toLocaleLowerCase("es").includes(q) || f.team.toLocaleLowerCase("es").includes(q));
  }, [posicion, query, soloLibres, duenos]);

  const r = data.resumen;
  return <div className="space-y-4">
    <section className="glass-strong rounded-[28px] p-5 text-white">
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-[#a78bfa]">Mercado de LALIGA · {fecha(data.fecha)}</p>
      <h2 className="mt-1 text-2xl font-bold tracking-tight">Quién sube y quién baja</h2>
      <p className="mt-1 text-xs text-neutral-400">Todos los jugadores de LaLiga, tras el cambio de valores de la madrugada. Cruzado con tu liga.</p>
      <div className="mt-4 grid grid-cols-4 gap-2 text-center">
        <Dato valor={r.suben} label="Suben" clase="text-emerald-400" />
        <Dato valor={r.bajan} label="Bajan" clase="text-rose-400" />
        <Dato valor={r.rachaSubiendo} label="3+ días subiendo" clase="text-white" />
        <Dato valor={r.enMaximos} label="En máximos" clase="text-amber-300" />
      </div>
    </section>

    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist">
      {PESTANAS.map((p) => <button key={p.id} type="button" role="tab" aria-selected={pestana === p.id} onClick={() => setPestana(p.id)} className={`min-h-10 shrink-0 rounded-2xl px-4 text-sm font-bold ${pestana === p.id ? "bg-[#7c3aed] text-white" : "glass text-neutral-400"}`}>{p.label}</button>)}
    </div>

    {pestana !== "equipos" && pestana !== "chollo" && <>
      <label className="flex min-h-11 items-center gap-2 rounded-2xl glass px-4 text-neutral-500"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar jugador o equipo…" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-neutral-600"/></label>
      <div className="flex flex-wrap gap-2">
        {POSICIONES.map((p) => <button key={p} type="button" onClick={() => setPosicion(p)} aria-pressed={posicion === p} className={`min-h-9 grow rounded-xl px-2 text-xs font-bold ${posicion === p ? "bg-white/15 text-white" : "glass text-neutral-500"}`}>{p === "TODAS" ? "Todas" : p}</button>)}
        <button type="button" onClick={() => setSoloLibres((v) => !v)} aria-pressed={soloLibres} className={`min-h-9 grow rounded-xl px-2 text-xs font-bold ${soloLibres ? "bg-emerald-500/20 text-emerald-300" : "glass text-neutral-500"}`}>Sin dueño en tu liga</button>
      </div>
    </>}

    {(pestana === "hoy" || pestana === "semana" || pestana === "rachas" || pestana === "manana") && <LadoSwitch lado={lado} onChange={setLado} />}

    {pestana === "hoy" && <Lista filas={ordenar(data.filas.filter(filtrar), (f) => f.hoy, lado)} duenos={duenos} enMercado={enMercado} onSelect={setSelected}
      cifra={(f) => <><b className={tono(f.hoy)}>{signedMillions(f.hoy)}</b><span>{percent(f.hoyPct, 1)} · {millions(f.valor)}</span></>}
      nota="Lo ganado o perdido en el último cambio de mercado, y la línea de los últimos 30 días." />}

    {pestana === "semana" && <Lista filas={ordenar(data.filas.filter(filtrar), (f) => f.semana, lado)} duenos={duenos} enMercado={enMercado} onSelect={setSelected}
      cifra={(f) => <><b className={tono(f.semana)}>{signedMillions(f.semana)}</b><span>{percent(f.semanaPct, 1)} · {millions(f.valor)}</span></>}
      nota="Valor de hoy frente al de hace siete cambios de mercado." />}

    {pestana === "rachas" && <Lista filas={ordenar(data.filas.filter((f) => filtrar(f) && (lado === "sube" ? f.racha >= 3 : f.racha <= -3)), (f) => f.rachaEuros, lado)} duenos={duenos} enMercado={enMercado} onSelect={setSelected}
      cifra={(f) => <><b className={tono(f.rachaEuros)}>{signedMillions(f.rachaEuros)}</b><span>{Math.abs(f.racha)} días{f.rachaDesde ? `, desde el ${fechaCorta(f.rachaDesde)}` : ""}</span></>}
      nota="Días seguidos subiendo (o bajando) y lo acumulado en la racha. Solo rachas de 3 días o más." />}

    {pestana === "maximos" && <Lista filas={data.filas.filter((f) => filtrar(f) && f.enMaximos).sort((a, b) => b.hoy - a.hoy)} duenos={duenos} enMercado={enMercado} onSelect={setSelected}
      cifra={(f) => <><b className="text-amber-300">{millions(f.valor)}</b><span className={tono(f.hoy)}>{signedMillions(f.hoy)} hoy</span></>}
      nota="Valen hoy más que nunca esta temporada, y siguen subiendo." />}

    {pestana === "manana" && <Manana data={data} lado={lado} porId={porId} filtrar={filtrar} duenos={duenos} enMercado={enMercado} onSelect={setSelected} />}

    {pestana === "chollo" && <Chollo ids={data.chollos} porId={porId} duenos={duenos} enMercado={enMercado} onSelect={setSelected} />}

    {pestana === "equipos" && <Equipos data={data} />}

    {selected ? <PlayerDetails player={selected} onClose={() => setSelected(null)}/> : null}
  </div>;
}

function ordenar(filas: FilaMercado[], valor: (f: FilaMercado) => number, lado: "sube" | "baja"): FilaMercado[] {
  return filas.filter((f) => (lado === "sube" ? valor(f) > 0 : valor(f) < 0)).sort((a, b) => (lado === "sube" ? valor(b) - valor(a) : valor(a) - valor(b)));
}

function Dato({ valor, label, clase }: { valor: number; label: string; clase: string }) {
  return <div className="rounded-2xl bg-white/[.05] px-1 py-2"><p className={`text-xl font-black tabular-nums ${clase}`}>{valor}</p><p className="text-[10px] leading-3 text-neutral-500">{label}</p></div>;
}

function LadoSwitch({ lado, onChange }: { lado: "sube" | "baja"; onChange: (l: "sube" | "baja") => void }) {
  return <div className="grid grid-cols-2 gap-1 rounded-2xl glass p-1">
    <button type="button" onClick={() => onChange("sube")} aria-pressed={lado === "sube"} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold ${lado === "sube" ? "bg-emerald-500/15 text-emerald-300" : "text-neutral-500"}`}><TrendingUp size={16}/>Suben</button>
    <button type="button" onClick={() => onChange("baja")} aria-pressed={lado === "baja"} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold ${lado === "baja" ? "bg-rose-500/15 text-rose-300" : "text-neutral-500"}`}><TrendingDown size={16}/>Bajan</button>
  </div>;
}

type PropsFila = { duenos: Map<string, Dueno>; enMercado: Set<string>; onSelect: (p: Player) => void };

function Lista({ filas, cifra, nota, ...rest }: PropsFila & { filas: FilaMercado[]; cifra: (f: FilaMercado) => React.ReactNode; nota: string }) {
  const [todas, setTodas] = useState(false);
  if (filas.length === 0) return <Empty>Ningún jugador con este criterio.</Empty>;
  const visibles = todas ? filas : filas.slice(0, TOP);
  return <>
    <ol className="ll-stagger divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
      {visibles.map((f, i) => <Fila key={f.id} f={f} puesto={i + 1} {...rest}><span className="flex flex-col items-end text-right text-[11px] leading-4 text-neutral-500 tabular-nums [&>b]:text-sm">{cifra(f)}</span></Fila>)}
    </ol>
    {filas.length > TOP && !todas && <button type="button" onClick={() => setTodas(true)} className="w-full rounded-2xl glass py-3 text-sm font-bold text-[#a78bfa]">Ver los {filas.length}</button>}
    <p className="px-1 text-[11px] leading-4 text-neutral-500">{nota}</p>
  </>;
}

function Fila({ f, puesto, duenos, enMercado, onSelect, children }: PropsFila & { f: FilaMercado; puesto: number; children: React.ReactNode }) {
  const dueno = duenos.get(f.id);
  return <li>
    <button type="button" onClick={() => onSelect(aJugador(f))} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
      <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-neutral-600">{puesto}</span>
      <PlayerImage player={aJugador(f)} size={38}/>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-white">{f.name}</span>
        <span className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
          {f.position} · {f.team}
          {dueno ? <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${dueno.mio ? "bg-[#7c3aed]/25 text-[#c4b5fd]" : "bg-white/8 text-neutral-300"}`}>{dueno.nombre}</span> : null}
          {enMercado.has(f.id) ? <span className="rounded-full bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold text-emerald-300">En tu mercado</span> : null}
        </span>
      </span>
      <Linea valores={f.linea} />
      {children}
    </button>
  </li>;
}

function Linea({ valores }: { valores: number[] }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const puntos = valores.map((v, i) => `${(i / (valores.length - 1)) * 44},${16 - ((v - min) / rango) * 14 - 1}`).join(" ");
  const sube = valores.at(-1)! >= valores[0]!;
  return <svg width="44" height="16" viewBox="0 0 44 16" className="hidden shrink-0 min-[380px]:block" aria-hidden><polyline points={puntos} fill="none" strokeWidth="1.5" strokeLinejoin="round" className={sube ? "stroke-emerald-400" : "stroke-rose-400"} /></svg>;
}

function Manana({ data, lado, porId, filtrar, ...rest }: PropsFila & { data: InformeMercado; lado: "sube" | "baja"; porId: Map<string, FilaMercado>; filtrar: (f: FilaMercado) => boolean }) {
  const lista: Prevision[] = lado === "sube" ? data.manana.suben : data.manana.bajan;
  const filas = lista.flatMap((p) => { const f = porId.get(p.id); return f && filtrar(f) ? [{ f, p }] : []; });
  const { ayer, ventana } = data.acierto;
  return <>
    {(ayer || ventana) && <div className="flex gap-3 rounded-[22px] border border-emerald-500/20 bg-emerald-500/[.07] p-4 text-[12px] leading-5 text-emerald-100">
      <Sparkles size={18} className="mt-0.5 shrink-0 text-emerald-300"/>
      <p>
        {ayer ? <>La previsión de ayer acertó <b>{ayer.acertados} de {ayer.total}</b> ({percent(ayer.acertados / ayer.total, 0)}). </> : null}
        {ventana ? <>En los últimos {ventana.dias} cambios de mercado, <b>{percent(ventana.acertados / ventana.total, 0)}</b> ({ventana.acertados} de {ventana.total}).</> : null}
        <span className="block text-emerald-200/60">Comprobado hacia atrás, usando cada día solo lo que se sabía la víspera.</span>
      </p>
    </div>}
    {filas.length === 0 ? <Empty>Ningún jugador con este criterio.</Empty> :
      <ol className="ll-stagger divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
        {filas.map(({ f, p }, i) => <Fila key={f.id} f={f} puesto={i + 1} {...rest}>
          <span className="flex flex-col items-end text-right text-[11px] leading-4 tabular-nums">
            <b className={`text-sm ${lado === "sube" ? "text-emerald-400" : "text-rose-400"}`}>{percent(p.probabilidad, 0)}</b>
            <span className="text-neutral-500">{f.tendencia === "acelera" ? "acelera" : f.tendencia === "frena" ? "frena" : `${Math.abs(f.racha)} días`}</span>
          </span>
        </Fila>)}
      </ol>}
    <p className="px-1 text-[11px] leading-4 text-neutral-500">
      La probabilidad es cuántas veces esta temporada siguió igual al día siguiente un jugador en la misma situación (subiendo o bajando, días de racha, si hoy aceleró o frenó). «Acelera»: hoy se movió más que ayer; «frena»: menos de la mitad. Es una tendencia, no una garantía.
    </p>
  </>;
}

function Chollo({ ids, porId, ...rest }: PropsFila & { ids: string[]; porId: Map<string, FilaMercado> }) {
  const filas = ids.flatMap((id) => porId.get(id) ?? []);
  const primero = filas[0];
  if (!primero) return <Empty>Hoy no hay ningún jugador barato, disponible y subiendo.</Empty>;
  return <>
    <div className="rounded-[26px] border border-amber-300/20 bg-amber-300/[.06] p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[.12em] text-amber-300"><Gem size={14}/>Barato, en forma y subiendo</p>
      <button type="button" onClick={() => rest.onSelect(aJugador(primero))} className="mt-3 flex w-full items-center gap-3 text-left">
        <PlayerImage player={aJugador(primero)} size={56}/>
        <span className="min-w-0">
          <span className="block text-lg font-black text-white">{primero.name}</span>
          <span className="block text-xs text-neutral-400">{primero.position} · {primero.team}{rest.duenos.get(primero.id) ? ` · ${rest.duenos.get(primero.id)!.nombre}` : " · sin dueño en tu liga"}</span>
        </span>
      </button>
      <p className="mt-3 text-[13px] leading-5 text-neutral-300">
        Vale {millions(primero.valor)}, lleva {primero.averagePoints.toFixed(1).replace(".", ",")} puntos de media y {primero.points} en la temporada, y hoy sube {percent(primero.hoyPct, 1)}.
      </p>
    </div>
    {filas.length > 1 && <ol className="divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
      {filas.slice(1).map((f, i) => <Fila key={f.id} f={f} puesto={i + 2} {...rest}><span className="flex flex-col items-end text-right text-[11px] leading-4 tabular-nums"><b className="text-sm text-white">{millions(f.valor)}</b><span className="text-neutral-500">{f.averagePoints.toFixed(1).replace(".", ",")} pts/partido</span></span></Fila>)}
    </ol>}
    <p className="px-1 text-[11px] leading-4 text-neutral-500">Los que más puntos de media dan por cada millón entre los que suben hoy, valen 8 M€ o menos y no están lesionados ni sancionados.</p>
  </>;
}

function Equipos({ data }: { data: InformeMercado }) {
  return <>
    <ol className="ll-stagger divide-y divide-white/[.06] overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
      {data.equipos.map((e, i) => <li key={e.teamId} className="flex items-center gap-3 px-3 py-2.5">
        <span className="w-5 text-center text-xs font-bold tabular-nums text-neutral-600">{i + 1}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-white">{e.team}</span><span className="text-[11px] text-neutral-500">{e.suben} suben · {e.bajan} bajan</span></span>
        <span className="flex flex-col items-end text-right text-[11px] leading-4 tabular-nums"><b className={`text-sm ${tono(e.hoy)}`}>{signedMillions(e.hoy)}</b><span className="text-neutral-500">{millions(e.plantilla)}</span></span>
      </li>)}
    </ol>
    <p className="px-1 text-[11px] leading-4 text-neutral-500">Suma del cambio de hoy de todos sus jugadores, y el valor total de la plantilla.</p>
  </>;
}

