import { onceOptimo, predecirJugadores } from "./prediccion.ts";
import type { DificultadDeEquipo } from "./difficulty.ts";
import type { PlayerWithProbability } from "./types.ts";

/**
 * «¿Y si vendo a estos?»: con cuánto te quedas y cuántos puntos esperados pierde
 * tu mejor once. Vender a LALIGA se cobra a valor de mercado, que es lo que se
 * suma. `despues` es `null` si con los que quedan no se llena ninguna formación.
 */
export type Simulacion = { ingresos: number; cajaFinal: number | null; antes: number | null; despues: number | null };

export function simularVentas(
  players: PlayerWithProbability[],
  vender: Set<string>,
  caja: number | null,
  dificultad: Record<string, DificultadDeEquipo> | null,
  jornada: number | null,
): Simulacion {
  const vendidos = players.filter((p) => vender.has(p.id));
  const ingresos = vendidos.reduce((s, p) => s + (p.marketValue || 0), 0);
  const antes = onceOptimo(predecirJugadores(players, dificultad, jornada))?.total ?? null;
  const despues = onceOptimo(predecirJugadores(players.filter((p) => !vender.has(p.id)), dificultad, jornada))?.total ?? null;
  return { ingresos, cajaFinal: caja === null ? null : caja + ingresos, antes, despues };
}
