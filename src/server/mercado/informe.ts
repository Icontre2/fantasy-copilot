import { informeDeMercado, type InformeMercado, type SerieJugador } from '@/app/fantasy/mercado-global';
import { getMarketValueHistory, getPlayerCatalog } from '@/src/server/laliga/read';
import { hasSupabaseAdmin, supabaseAdmin } from '@/src/server/storage/supabase-admin';
import { hayQueRehacer } from './cuando';

/**
 * El informe de mercado de LALIGA (ver `app/fantasy/mercado-global.ts`): se
 * construye con el histórico público de todos los jugadores (~600 peticiones,
 * ~10 s) y se guarda UNA vez por cambio de mercado en `fantasy_market_report`.
 * Lo pide el cron de madrugada; si aún no existe, la primera visita del día lo
 * construye.
 *
 * Sin datos de nadie: es el mismo para todos los usuarios y todas las ligas.
 */

const CONCURRENCIA = 12;
const TABLA = 'fantasy_market_report';

let enMemoria: InformeMercado | null = null;
let enCurso: Promise<InformeMercado> | null = null;

async function construir(): Promise<InformeMercado> {
  const catalogo = await getPlayerCatalog();
  const vivos = catalogo.filter((p) => p.status !== 'out_of_league');
  const series = new Map<string, SerieJugador['serie']>();
  let i = 0;
  const trabajador = async () => {
    while (i < vivos.length) {
      const p = vivos[i++]!;
      try {
        const puntos = await getMarketValueHistory(p.id, { silencioso: true });
        series.set(p.id, puntos.map((x) => ({ fecha: x.date.slice(0, 10), valor: x.marketValue })));
      } catch {
        // Un jugador sin histórico se queda fuera; el resto del informe vale igual.
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCIA }, trabajador));

  const jugadores: SerieJugador[] = vivos.flatMap((p) => {
    const serie = series.get(p.id);
    if (!serie || serie.length === 0) return [];
    return [{
      id: p.id,
      name: p.name,
      team: p.team,
      teamId: p.teamId ?? '',
      position: p.position,
      image: p.image,
      status: p.status,
      averagePoints: Number(p.averagePoints) || 0,
      points: Number(p.points) || 0,
      serie,
    }];
  });
  const informe = informeDeMercado(jugadores);
  if (!informe) throw new Error('LALIGA no ha devuelto cotizaciones suficientes para el informe de mercado.');
  console.info('[mercado/informe] construido', { fecha: informe.fecha, jugadores: informe.resumen.jugadores, sinHistorico: vivos.length - jugadores.length });
  return informe;
}

async function leerGuardado(): Promise<InformeMercado | null> {
  if (!hasSupabaseAdmin()) return null;
  const { data, error } = await supabaseAdmin().from(TABLA).select('datos').order('fecha', { ascending: false }).limit(1).maybeSingle();
  if (error) {
    console.warn('[mercado/informe] no se pudo leer', error.message);
    return null;
  }
  return (data?.datos as InformeMercado | undefined) ?? null;
}

async function guardar(informe: InformeMercado): Promise<void> {
  if (!hasSupabaseAdmin()) return;
  const { error } = await supabaseAdmin().from(TABLA).upsert({ fecha: informe.fecha, datos: informe, generado: informe.generado });
  if (error) console.warn('[mercado/informe] no se pudo guardar', error.message);
}

/** Construye y guarda, sin dos construcciones a la vez en el mismo proceso. */
export function rehacerInforme(): Promise<InformeMercado> {
  enCurso ??= construir()
    .then(async (informe) => {
      enMemoria = informe;
      await guardar(informe);
      return informe;
    })
    .finally(() => {
      enCurso = null;
    });
  return enCurso;
}

/** El último informe; lo rehace si ya hay un cambio de mercado más nuevo. */
export async function obtenerInforme(ahora: Date = new Date()): Promise<InformeMercado> {
  const actual = enMemoria ?? (await leerGuardado());
  if (actual) enMemoria = actual;
  if (actual && !hayQueRehacer(actual, ahora)) return actual;
  try {
    return await rehacerInforme();
  } catch (error) {
    // Mejor el de ayer que nada: la pantalla dice de qué día es.
    if (actual) return actual;
    throw error;
  }
}
