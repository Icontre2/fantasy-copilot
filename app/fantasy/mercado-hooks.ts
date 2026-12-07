"use client";

import { useEffect, useMemo, useState } from "react";
import { getCacheado } from "./api";
import { contextoDe, type ContextoMercado } from "./consejos";
import type { InformeMercado } from "./mercado-global";
import type { DashboardResponse, MarketResponse, TeamsResponse } from "./types";

/** El informe de mercado de LALIGA, o `null` mientras carga o si falla: es apoyo, nunca tumba una pantalla. */
export function useInformeMercado(): ContextoMercado | null {
  const [informe, setInforme] = useState<InformeMercado | null>(null);
  useEffect(() => {
    let cancelado = false;
    getCacheado<InformeMercado>("/api/fantasy/mercado-laliga").then((r) => { if (!cancelado) setInforme(r); }).catch(() => undefined);
    return () => { cancelado = true; };
  }, []);
  return useMemo(() => (informe ? contextoDe(informe) : null), [informe]);
}

export type Dueno = { nombre: string; mio: boolean; managerId: string };

/** Quién tiene a cada jugador en tu liga y quién sale hoy en tu mercado. Si falla, la pantalla sigue sin ello. */
export function useMiLiga(leagueId: string) {
  const [duenos, setDuenos] = useState<Map<string, Dueno>>(new Map());
  const [enMercado, setEnMercado] = useState<Set<string>>(new Set());
  const [cargado, setCargado] = useState(false);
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
        for (const p of t.players) mapa.set(p.id, { nombre: mio ? "Tuyo" : t.manager.name, mio, managerId: t.manager.id });
      }
      setDuenos(mapa);
    }).catch(() => undefined).finally(() => { if (!cancelado) setCargado(true); });
    getCacheado<MarketResponse>(`/api/fantasy/leagues/${id}/market`)
      .then((m) => { if (!cancelado) setEnMercado(new Set((m.market ?? []).map((e) => e.player.id))); })
      .catch(() => undefined);
    return () => { cancelado = true; };
  }, [leagueId]);
  return { duenos, enMercado, cargado };
}
