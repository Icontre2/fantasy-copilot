"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Euro, Search, TrendingDown, TrendingUp } from "lucide-react";
import { useDificultad } from "./difficulty";
import { simularVentas } from "./simulador";
import { getCacheado } from "./api";
import { consejoDeVenta, type ContextoMercado } from "./consejos";
import { millions, signedMillions } from "./format";
import { useLeagueId } from "./league-context";
import { useInformeMercado } from "./mercado-hooks";
import { PlayerImage } from "./PlayerImage";
import type { MarketResponse, Player, PlayerWithProbability } from "./types";

/**
 * Arriba de tu plantilla: cuántos juegan, cuántos suben y bajan hoy, y a quién
 * vender según el mercado de LALIGA (reglas en `consejos.ts`). Junto a cada
 * consejo, «Sustituto» enseña quién de su posición está hoy en el mercado de tu
 * liga, para no quedarte cojo al vender.
 */
const NO_JUEGA = new Set(["injured", "suspended", "out_of_league"]);

export function VentasCard({ players, enOnce, caja, onSelect }: { players: PlayerWithProbability[]; enOnce: Set<string>; caja: number | null; onSelect: (p: Player) => void }) {
  const mercado = useInformeMercado();
  const dificultad = useDificultad();
  const [vender, setVender] = useState<Set<string>>(new Set());
  const alternar = (id: string) => setVender((v) => { const n = new Set(v); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const simulacion = useMemo(() => (vender.size ? simularVentas(players, vender, caja, dificultad?.byTeam ?? null, dificultad?.week ?? null) : null), [players, vender, caja, dificultad]);
  const [abierto, setAbierto] = useState(true);
  const [sustitutoDe, setSustitutoDe] = useState<string | null>(null);

  const resumen = useMemo(() => {
    const juegan = players.filter((p) => !NO_JUEGA.has(p.status)).length;
    let suben = 0, bajan = 0;
    for (const p of players) {
      const h = mercado?.filas.get(p.id)?.hoy ?? 0;
      if (h > 0) suben += 1;
      if (h < 0) bajan += 1;
    }
    const consejos = players.flatMap((p) => {
      const c = consejoDeVenta(mercado?.filas.get(p.id), enOnce.has(p.id), mercado?.manana.get(p.id));
      return c ? [{ player: p, consejo: c }] : [];
    }).sort((a, b) => (a.consejo.accion === b.consejo.accion ? 0 : a.consejo.accion === "vender" ? -1 : 1));
    return { juegan, suben, bajan, consejos };
  }, [players, mercado, enOnce]);

  return <section className="space-y-3">
    <div className="grid grid-cols-3 gap-2 text-center">
      <Chip><b className="text-white">{resumen.juegan}</b><span className="text-neutral-500">/{players.length} juegan</span></Chip>
      <Chip>{mercado ? <><TrendingUp size={13} className="text-emerald-400"/><b className="text-emerald-400">{resumen.suben}</b><TrendingDown size={13} className="ml-1 text-rose-400"/><b className="text-rose-400">{resumen.bajan}</b><span className="text-neutral-500">hoy</span></> : <span className="text-neutral-500">…</span>}</Chip>
      <Chip><b className={resumen.consejos.length ? "text-rose-300" : "text-white"}>{mercado ? resumen.consejos.length : "…"}</b><span className="text-neutral-500">a revisar</span></Chip>
    </div>

    {mercado && resumen.consejos.length > 0 && <div className="overflow-hidden rounded-[24px] border border-white/8 bg-white/[.03]">
      <button type="button" onClick={() => setAbierto((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="flex -space-x-2">{resumen.consejos.slice(0, 3).map(({ player }) => <span key={player.id} className="rounded-full ring-2 ring-[#0b0b0d]"><PlayerImage player={player} size={30}/></span>)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-white">{resumen.consejos.map((c) => c.player.name).join(" · ")}</span>
          <span className="text-[11px] text-rose-300">{resumen.consejos.filter((c) => c.consejo.accion === "vender").length} para vender · {resumen.consejos.filter((c) => c.consejo.accion === "sustituto").length} por cubrir</span>
        </span>
        <ChevronDown size={18} className={`text-neutral-500 transition-transform ${abierto ? "rotate-180" : ""}`}/>
      </button>
      {abierto && <ul className="divide-y divide-white/[.06] border-t border-white/[.06]">
        {resumen.consejos.map(({ player, consejo }) => <li key={player.id} className={`border-l-2 ${consejo.accion === "vender" ? "border-rose-400" : "border-amber-300"}`}>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <button type="button" onClick={() => onSelect(player)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <PlayerImage player={player} size={40}/>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-white">{player.name}</span>
                <span className={`block text-[12px] leading-4 ${consejo.accion === "vender" ? "text-rose-300" : "text-amber-200"}`}>{consejo.texto}</span>
              </span>
            </button>
            <button type="button" onClick={() => alternar(player.id)} aria-pressed={vender.has(player.id)} aria-label={`Simular la venta de ${player.name}`} className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${vender.has(player.id) ? "border-rose-400 bg-rose-500/25 text-rose-200" : "border-white/15 text-transparent"}`}><Check size={15}/></button>
            <button type="button" onClick={() => setSustitutoDe((v) => (v === player.id ? null : player.id))} aria-expanded={sustitutoDe === player.id} className="flex shrink-0 items-center gap-1 rounded-xl px-2 py-2 text-xs font-bold text-white/80"><Search size={14}/>Sustituto</button>
          </div>
          {sustitutoDe === player.id && <Sustitutos player={player} mercado={mercado} onSelect={onSelect}/>}
        </li>)}
      </ul>}
      {abierto && (simulacion ? <Simulacion s={simulacion} vendidos={vender.size} jornada={dificultad?.proxima?.week ?? dificultad?.week ?? null}/> : <p className="border-t border-white/[.06] px-4 py-2.5 text-[11px] text-neutral-500">Marca la casilla de los que venderías y te digo con cuánto te quedas y cómo queda tu once.</p>)}
    </div>}
  </section>;
}

function Simulacion({ s, vendidos, jornada }: { s: ReturnType<typeof simularVentas>; vendidos: number; jornada: number | null }) {
  const pierde = s.antes !== null && s.despues !== null ? Math.round((s.antes - s.despues) * 10) / 10 : null;
  const f = (n: number) => n.toFixed(1).replace(".", ",");
  return <div className="space-y-2 border-t border-white/[.06] p-3">
    <div className="flex items-center justify-between rounded-2xl bg-white/[.05] px-4 py-3">
      <span className="flex items-center gap-2 text-sm text-neutral-300"><Euro size={16}/>{s.cajaFinal !== null ? "Te quedas con" : `Ingresas (${vendidos})`}</span>
      <b className="text-lg font-black tabular-nums text-white">{millions(s.cajaFinal ?? s.ingresos)}</b>
    </div>
    {s.despues === null
      ? <p className="rounded-2xl bg-rose-500/15 px-4 py-3 text-[13px] leading-5 text-rose-200">Con los que te quedan no llenas ninguna formación: ficha antes de la jornada{jornada ? ` ${jornada}` : ""} o no vendas a todos.</p>
      : pierde !== null && pierde > 0
        ? <p className="rounded-2xl bg-rose-500/15 px-4 py-3 text-[13px] leading-5 text-rose-200">Con estas ventas tu once pasa de {f(s.antes!)} a {f(s.despues)} puntos esperados: ficha a alguien antes de la jornada{jornada ? ` ${jornada}` : ""} o no vendas a todos.</p>
        : <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-[13px] leading-5 text-emerald-200">Tu once no pierde puntos esperados ({s.antes !== null ? f(s.antes) : "—"}): son ventas sin coste para la jornada.</p>}
  </div>;
}

function Chip({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-11 items-center justify-center gap-1 rounded-2xl bg-white/[.05] px-2 text-sm tabular-nums">{children}</div>;
}

/** Quién de su posición está hoy a la venta en tu liga, los que mejor puntúan primero. */
function Sustitutos({ player, mercado, onSelect }: { player: Player; mercado: ContextoMercado; onSelect: (p: Player) => void }) {
  const leagueId = useLeagueId();
  const [market, setMarket] = useState<MarketResponse["market"] | null>(null);
  useEffect(() => {
    if (!leagueId) return;
    let cancelado = false;
    getCacheado<MarketResponse>(`/api/fantasy/leagues/${encodeURIComponent(leagueId)}/market`).then((m) => { if (!cancelado) setMarket(m.market ?? []); }).catch(() => { if (!cancelado) setMarket([]); });
    return () => { cancelado = true; };
  }, [leagueId]);
  if (market === null) return <p className="px-4 pb-3 text-xs text-neutral-500">Buscando en tu mercado…</p>;
  const candidatos = market
    .filter((e) => e.player.position === player.position && e.player.id !== player.id && !NO_JUEGA.has(e.player.status))
    .sort((a, b) => b.player.averagePoints - a.player.averagePoints)
    .slice(0, 4);
  if (candidatos.length === 0) return <p className="px-4 pb-3 text-xs text-neutral-500">Hoy no hay ningún {player.position} a la venta en tu liga.</p>;
  return <ul className="space-y-1 px-3 pb-3">
    {candidatos.map((e) => {
      const hoy = mercado.filas.get(e.player.id)?.hoy ?? null;
      return <li key={e.marketId}><button type="button" onClick={() => onSelect(e.player)} className="flex w-full items-center gap-2.5 rounded-xl bg-white/[.04] px-2.5 py-2 text-left">
        <PlayerImage player={e.player} size={30}/>
        <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-white">{e.player.name}</span><span className="text-[11px] text-neutral-500">{e.player.team} · media {e.player.averagePoints.toFixed(1).replace(".", ",")}</span></span>
        <span className="text-right text-[11px] tabular-nums"><b className="block text-white">{millions(e.salePrice)}</b>{hoy !== null && <span className={hoy > 0 ? "text-emerald-400" : hoy < 0 ? "text-rose-400" : "text-neutral-500"}>{signedMillions(hoy)} hoy</span>}</span>
      </button></li>;
    })}
  </ul>;
}
