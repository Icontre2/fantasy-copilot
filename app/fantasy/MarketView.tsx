"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { getCacheado, post } from "./api";
import { cambioHastaJornada, cambiosHasta, cortePuntosPorMillon, etiquetasDeMercado, type Etiqueta } from "./consejos";
import { useInformeMercado } from "./mercado-hooks";
import type { DashboardResponse } from "./types";

import { millions, percent, shortDate, signedMillions, UNKNOWN } from "./format";
import { puntosPorMillon, salidaSobreValor } from "./market-metrics";
import type { MarketResponse } from "./types";
import { Empty } from "./ui";
import { PlayerDetails } from "./PlayerDetails";
import { PlayerImage } from "./PlayerImage";
import { useDificultad } from "./difficulty";
import { projectPlayerPoints } from "./projection";
import type { Player, PlayerWithProbability } from "./types";

type PositionFilter = "TODAS" | "POR" | "DEF" | "MED" | "DEL";
type SourceFilter = "TODOS" | "MERCADO" | "MANAGER";

/**
 * Criterios de orden. Cada uno es una METRICA REAL publicada por LALIGA.
 *
 * «Proy.» ordena por los puntos previstos para la jornada, con el mismo modelo
 * que tu plantilla (`projection.ts`): media, forma, casa/fuera, cuotas y
 * titularidad. Es una estimación y se marca con ≈ en cada tarjeta.
 */
type Orden = "CIERRE" | "SALIDA" | "PROY" | "SUBE" | "PPM";
/** Lesionado, sancionado o fuera de la liga: su previsión es cero y se dice con palabras. */
const NO_JUEGA = new Set(["injured", "suspended", "out_of_league"]);
const ORDENES: Array<{ id: Orden; label: string }> = [
  { id: "CIERRE", label: "Cierre" },
  { id: "SALIDA", label: "Precio" },
  { id: "PROY", label: "Proy." },
  { id: "SUBE", label: "Sube" },
  { id: "PPM", label: "Pts/M€" },
];

const TONO_ETIQUETA: Record<Etiqueta["id"], string> = {
  pujar: "border-rose-400/40 text-rose-300",
  chollo: "border-emerald-400/40 text-emerald-300",
  esperar: "border-sky-400/40 text-sky-300",
  maximos: "border-amber-300/40 text-amber-200",
};

/** Lo que dice el mercado de LALIGA de este jugador: cuánto se movió hoy, cuánto se espera hasta la jornada y sus etiquetas. */
function Tendencias({ hoy, hasta, jornada, etiquetas }: { hoy: number | null; hasta: number | null; jornada: number | null; etiquetas: Etiqueta[] }) {
  if (hoy === null && etiquetas.length === 0) return null;
  const tono = (x: number) => (x > 0 ? "text-emerald-400" : x < 0 ? "text-rose-400" : "text-neutral-500");
  return <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
    {etiquetas.map((e) => <span key={e.id} className={`rounded-full border px-2 py-0.5 font-bold ${TONO_ETIQUETA[e.id]}`}>{e.texto}</span>)}
    <span className="ml-auto flex gap-3 tabular-nums">
      {hoy !== null && <span className="text-neutral-500">Hoy <b className={tono(hoy)}>{signedMillions(hoy)}</b></span>}
      {hasta !== null && jornada !== null && <span className="text-neutral-500">Hasta J{jornada} <b className={tono(hasta)}>≈ {signedMillions(hasta)}</b></span>}
    </span>
  </div>;
}

/** «2,4 pts/M€», o el guion si no hay valor con el que dividir. */
function textoPpm(points: number, marketValue: number): string {
  const ppm = puntosPorMillon(points, marketValue);
  return ppm === null ? UNKNOWN : `${ppm.toFixed(1).replace(".", ",")} pts/M€`;
}

/**
 * "1 puja" y no "1 pujas". Cuando LALIGA no publica el numero se dice que no se
 * sabe, que no es lo mismo que decir que no hay ninguna.
 */
function pujas(numero: number | undefined): string {
  if (numero === undefined) return `${UNKNOWN} pujas`;
  return numero === 1 ? "1 puja" : `${numero} pujas`;
}

/** Horas que faltan para que expire, o `null` si LALIGA no publica la fecha. */
function horasParaCierre(expiresAt: string | undefined, now: number): number | null {
  if (!expiresAt) return null;
  const fin = Date.parse(expiresAt);
  if (Number.isNaN(fin)) return null;
  return (fin - now) / 3_600_000;
}

/**
 * Mercado: quién está a la venta ahora mismo. Solo lectura.
 *
 * No hay "puja recomendada" ni "chollo": eso era Copilot y está fuera del
 * producto. Lo que sí falta y no se puede añadir es la puja ajena — LALIGA no
 * publica ni el importe ni quién puja, ni siquiera en vivo. Solo se ve la tuya.
 */
export function MarketView({ data, leagueId, onChanged }: { data: MarketResponse; leagueId: string; onChanged: () => void }) {
  const [selected, setSelected] = useState<Player | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<PositionFilter>("TODAS");
  const [source, setSource] = useState<SourceFilter>("TODOS");
  const [orden, setOrden] = useState<Orden>("CIERRE");
  /*
   * El reloj vive en estado, no se lee en el render.
   *
   * Leerlo en el render es impuro y ademas dejaba el contador congelado: una
   * subasta que "cierra en 3 h" seguia diciendo lo mismo una hora despues, hasta
   * que algo provocara un repintado. Con un tick por minuto la cuenta atras baja
   * sola, que es lo unico que la hace util.
   */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const dificultad = useDificultad();
  const porEquipo = dificultad?.byTeam;
  const mercado = useInformeMercado();
  const [miCaja, setMiCaja] = useState<number | null>(null);
  useEffect(() => {
    let cancelado = false;
    getCacheado<DashboardResponse>(`/api/fantasy/leagues/${encodeURIComponent(leagueId)}/dashboard`)
      .then((r) => { if (!cancelado) setMiCaja(r.me.teamMoney ?? r.me.estimatedCash ?? null); })
      .catch(() => undefined);
    return () => { cancelado = true; };
  }, [leagueId]);
  const cambiosRestantes = cambiosHasta(dificultad?.proxima?.inicio, new Date(now));
  const jornadaProxima = dificultad?.proxima?.week ?? null;
  const cortePpm = useMemo(() => (mercado ? cortePuntosPorMillon(data.market.map((e) => mercado.filas.get(e.player.id))) : null), [mercado, data.market]);
  const hastaJornada = useMemo(() => new Map(data.market.map((e) => {
    const f = mercado?.filas.get(e.player.id);
    return [e.marketId, f ? cambioHastaJornada(f, cambiosRestantes) : null] as const;
  })), [data.market, mercado, cambiosRestantes]);
  const proximoCambio = useMemo(() => {
    const hs = data.market.map((e) => horasParaCierre(e.expiresAt, now)).filter((h): h is number => h !== null && h > 0);
    return hs.length ? Math.min(...hs) : null;
  }, [data.market, now]);
  const proyeccion = useMemo(() => new Map(data.market.map((entry) => {
    const player = entry.player as PlayerWithProbability;
    return [entry.marketId, projectPlayerPoints(player, player.teamId ? porEquipo?.[player.teamId] : undefined)?.points ?? null] as const;
  })), [data.market, porEquipo]);
  const visible = useMemo(() => data.market.filter((entry) => {
    const matchesText = `${entry.player.name} ${entry.player.team}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesPosition = position === "TODAS" || entry.player.position === position;
    const isLeague = /laliga|market|mercado/i.test(entry.sellerKind);
    const matchesSource = source === "TODOS" || (source === "MERCADO" ? isLeague : !isLeague);
    return matchesText && matchesPosition && matchesSource;
  }).sort((a, b) => {
    if (orden === "SALIDA") return a.salePrice - b.salePrice;
    if (orden === "PROY") return (proyeccion.get(b.marketId) ?? -1) - (proyeccion.get(a.marketId) ?? -1);
    if (orden === "SUBE") return (hastaJornada.get(b.marketId) ?? -Infinity) - (hastaJornada.get(a.marketId) ?? -Infinity);
    if (orden === "PPM") {
      // Sin valor publicado va al final: desconocido no es «el peor».
      const pa = puntosPorMillon(a.player.points, a.player.marketValue) ?? -Infinity;
      const pb = puntosPorMillon(b.player.points, b.player.marketValue) ?? -Infinity;
      return pb - pa;
    }
    // Por cierre: primero lo que expira antes. Lo que no tiene fecha va al final,
    // no al principio: sin fecha no es urgente, es desconocido.
    const ha = horasParaCierre(a.expiresAt, now);
    const hb = horasParaCierre(b.expiresAt, now);
    if (ha === null && hb === null) return 0;
    if (ha === null) return 1;
    if (hb === null) return -1;
    return ha - hb;
  }), [data.market, position, query, source, orden, now, proyeccion, hastaJornada]);
  async function act(entry: MarketResponse["market"][number], action: "create" | "modify" | "cancel") {
    let amount: number | undefined;
    if (action !== "cancel") {
      const raw = window.prompt(action === "create" ? `Puja por ${entry.player.name} (euros)` : `Nueva puja por ${entry.player.name} (euros)`, String(entry.myBid?.amount ?? Math.max(entry.salePrice, entry.player.marketValue)));
      if (raw === null) return; amount = Number(raw.replace(/[^0-9]/g, ""));
      if (!Number.isSafeInteger(amount) || amount <= 0) { setMessage("Introduce un importe válido en euros."); return; }
    }
    const verb = action === "cancel" ? "cancelar" : action === "modify" ? "cambiar" : "realizar";
    if (!window.confirm(`¿Confirmas ${verb} la puja${amount ? ` de ${millions(amount)}` : ""} por ${entry.player.name}?`)) return;
    setBusy(entry.marketId); setMessage(null);
    try {
      const result = await post<{ confirmed: boolean }>(`/api/fantasy/leagues/${encodeURIComponent(leagueId)}/market/${encodeURIComponent(entry.marketId)}/bid`, { action, amount, expectedBidId: entry.myBid?.bidId, expectedBidAmount: entry.myBid?.amount });
      setMessage(result.confirmed ? "Operación confirmada por LALIGA." : "LALIGA respondió, pero no se pudo verificar todavía. Actualiza antes de repetir."); onChanged();
    } catch (caught) { setMessage(caught instanceof Error ? caught.message : "No se pudo completar la puja."); }
    finally { setBusy(null); }
  }
  if (data.market.length === 0) {
    return <Empty>No hay ningún jugador a la venta en el mercado de esta liga ahora mismo.</Empty>;
  }

  return (
    <div className="ll-stagger space-y-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-rose-400">{proximoCambio === null ? "En vivo" : proximoCambio < 1 ? `Cambia en ${Math.max(1, Math.round(proximoCambio * 60))} min` : `Cambia en ${Math.floor(proximoCambio)} h ${Math.round((proximoCambio % 1) * 60)} min`}</p>
        <h2 className="text-2xl font-bold tracking-tight text-white">Mercado · {visible.length}</h2>
        {miCaja !== null && <p className="mt-0.5 text-sm text-neutral-400">Puedes gastar <b className="text-white">{millions(miCaja)}</b></p>}
      </div>
      <label className="flex min-h-12 items-center gap-2 rounded-2xl glass px-4 text-neutral-400"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar jugador o equipo…" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-neutral-600"/></label>
      <div className="grid grid-cols-5 gap-1.5">{(["TODAS","POR","DEF","MED","DEL"] as PositionFilter[]).map((item) => <button key={item} type="button" onClick={() => setPosition(item)} aria-pressed={position === item} className={`min-h-11 rounded-xl px-1 text-[11px] font-bold ${position === item ? "bg-[#7c3aed] text-white" : "glass text-neutral-400"}`}>{item}</button>)}</div>
      <div className="grid grid-cols-3 gap-2">{([['TODOS','Todos'],['MERCADO','Liga'],['MANAGER','Managers']] as const).map(([id,label]) => <button key={id} type="button" onClick={() => setSource(id)} aria-pressed={source === id} className={`min-h-11 rounded-xl text-xs font-bold ${source === id ? "bg-[#7c3aed]/20 text-[#c4b5fd] ring-1 ring-[#7c3aed]" : "glass text-neutral-500"}`}>{label}</button>)}</div>
      {/*
        Las filas de filtros iban en scroll horizontal y el ultimo boton se veia
        cortado por el borde de la pantalla: parecia texto mal recortado, no un
        carrusel. Con `grid` cabe todo y no hay nada escondido.
      */}
      <div className="grid grid-cols-5 gap-1.5" aria-label="Ordenar">
        {ORDENES.map((item) => <button key={item.id} type="button" onClick={() => setOrden(item.id)} aria-pressed={orden === item.id} className={`min-h-11 rounded-xl px-1 text-[11px] font-bold ${orden === item.id ? "bg-white/10 text-white ring-1 ring-white/20" : "glass text-neutral-500"}`}>{item.label}</button>)}
      </div>
      {message && <p className="rounded-2xl glass p-4 text-sm text-neutral-200" role="status">{message}</p>}
      {visible.length === 0 ? <Empty>No hay jugadores que coincidan con estos filtros.</Empty> : visible.map((entry) => <article key={entry.marketId} className="rounded-[26px] glass p-4">
        <button type="button" onClick={() => setSelected(entry.player)} className="flex w-full items-center gap-3 text-left"><PlayerImage player={entry.player} size={58}/><div className="min-w-0 flex-1"><p className="truncate font-bold text-white">{entry.player.name}</p><p className="text-xs text-neutral-500">{entry.player.position} · {entry.player.team} · media {entry.player.averagePoints > 0 ? entry.player.averagePoints.toFixed(1).replace(".", ",") : UNKNOWN} · {pujas(entry.numberOfBids)}</p><p className="text-xs text-neutral-500">{entry.player.points} pts · {textoPpm(entry.player.points, entry.player.marketValue)}</p></div><div className="text-right"><p className="text-[10px] uppercase text-neutral-500">Salida</p><p className="font-bold text-white">{millions(entry.salePrice)}</p><SobreValor salePrice={entry.salePrice} marketValue={entry.player.marketValue}/></div></button>
        <Tendencias hoy={mercado?.filas.get(entry.player.id)?.hoy ?? null} hasta={hastaJornada.get(entry.marketId) ?? null} jornada={jornadaProxima} etiquetas={mercado ? etiquetasDeMercado(mercado.filas.get(entry.player.id), mercado.manana.get(entry.player.id), cortePpm) : []}/>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs"><MarketMetric label="Valor" value={millions(entry.player.marketValue)}/><MarketMetric label="Proy." value={NO_JUEGA.has(entry.player.status) ? "No juega" : proyeccion.get(entry.marketId) == null ? UNKNOWN : `≈ ${proyeccion.get(entry.marketId)!.toFixed(1).replace(".", ",")}`} accent/><MarketMetric label="Tu puja" value={entry.myBid ? millions(entry.myBid.amount) : UNKNOWN}/><MarketMetric label="Expira" value={shortDate(entry.expiresAt)}/></div>
        <Cierre horas={horasParaCierre(entry.expiresAt, now)}/>
        <div className="mt-3 flex gap-2">{entry.myBid ? <><button disabled={busy === entry.marketId} type="button" onClick={() => act(entry, "modify")} className="min-h-11 flex-1 rounded-2xl bg-[#7c3aed] px-3 text-sm font-bold text-white">Cambiar puja</button><button disabled={busy === entry.marketId} type="button" onClick={() => act(entry, "cancel")} className="min-h-11 rounded-2xl border border-red-500/30 px-4 text-sm font-semibold text-red-400">Cancelar</button></> : <button disabled={busy === entry.marketId} type="button" onClick={() => act(entry, "create")} className="min-h-12 w-full rounded-2xl bg-[#7c3aed] px-4 text-sm font-black text-white">Pujar ahora</button>}</div>
      </article>)}
      <p className="px-2 text-xs leading-5 text-neutral-400">
        &laquo;Pujas&raquo; es cuántas hay, no de quién ni de cuánto: LALIGA no publica las pujas
        ajenas. La columna &laquo;Tu puja&raquo; solo muestra la tuya. &laquo;Pts/M€&raquo; son sus
        puntos de la temporada divididos por su valor de hoy, y el porcentaje bajo el precio es
        cuánto pide de más o de menos respecto a ese valor. «Pujar hoy»: se prevé que mañana suba
        (≥ 80 %); «Espera»: que baje. «Chollo»: sube hoy y da más puntos por millón que tres de cada
        cuatro de los que están a la venta. «Hasta J»: su ritmo de los tres últimos días por los
        cambios de mercado que quedan hasta la jornada; una estimación, no una promesa.
      </p>
      {selected && <PlayerDetails player={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function MarketMetric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) { return <div className={`rounded-2xl px-2 py-2 ${accent ? "bg-[#d6ff75]/12 ring-1 ring-[#d6ff75]/25" : "glass-soft"}`}><p className="truncate text-[10px] text-neutral-500">{label}</p><p className={`mt-0.5 truncate font-bold ${accent ? "text-[#d6ff75]" : "text-white"}`}>{value}</p></div>; }

/**
 * Aviso de cierre proximo.
 *
 * Solo aparece cuando LALIGA publica `expirationDate` y quedan menos de 24 h:
 * un aviso permanente deja de avisar. El color va acompañado del texto con las
 * horas, porque el color solo no es una explicacion.
 */
function Cierre({ horas }: { horas: number | null }) {
  if (horas === null || horas > 24) return null;
  const vencido = horas <= 0;
  const urgente = horas <= 6;
  const tono = vencido
    ? "border-neutral-700 bg-white/[.03] text-neutral-500"
    : urgente
      ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
      : "border-amber-500/30 bg-amber-500/10 text-amber-300";
  const texto = vencido
    ? "La subasta ya ha vencido"
    : horas < 1
      ? `Cierra en ${Math.max(1, Math.round(horas * 60))} min`
      : `Cierra en ${Math.round(horas)} h`;
  return <p className={`mt-2 rounded-xl border px-3 py-1.5 text-center text-[11px] font-semibold ${tono}`}>{texto}</p>;
}

/**
 * Cuánto pide de más o de menos respecto a su valor de mercado. Los fichajes de
 * la propia liga salen a su valor; los de otros managers, a lo que quieran.
 * Por debajo de ±1 % no se dice nada: sería ruido.
 */
function SobreValor({ salePrice, marketValue }: { salePrice: number; marketValue: number }) {
  const diferencia = salidaSobreValor(salePrice, marketValue);
  if (diferencia === null || Math.abs(diferencia) < 0.01) return null;
  const caro = diferencia > 0;
  return (
    <p className={`mt-0.5 text-[10px] font-semibold tabular-nums ${caro ? "text-rose-300" : "text-emerald-300"}`}>
      {caro ? "+" : ""}{percent(diferencia, 0)} {caro ? "sobre" : "bajo"} valor
    </p>
  );
}
