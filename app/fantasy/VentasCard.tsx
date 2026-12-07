"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Search, TrendingDown, TrendingUp } from "lucide-react";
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

export function VentasCard({ players, enOnce, onSelect }: { players: PlayerWithProbability[]; enOnce: Set<string>; onSelect: (p: Player) => void }) {
  const mercado = useInformeMercado();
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
            <button type="button" onClick={() => setSustitutoDe((v) => (v === player.id ? null : player.id))} aria-expanded={sustitutoDe === player.id} className="flex shrink-0 items-center gap-1 rounded-xl px-2 py-2 text-xs font-bold text-white/80"><Search size={14}/>Sustituto</button>
          </div>
          {sustitutoDe === player.id && <Sustitutos player={player} mercado={mercado} onSelect={onSelect}/>}
        </li>)}
      </ul>}
    </div>}
  </section>;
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
