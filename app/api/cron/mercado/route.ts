import { rehacerInforme } from '@/src/server/mercado/informe';
import { fechaEnMadrid } from '@/src/server/mercado/cuando';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Rehace el informe de mercado de LALIGA tras el cambio de valores de la
 * madrugada, para que la primera visita del día no espere. Lo llama pg_cron
 * (ver supabase/migrations/20261207_informe_de_mercado.sql).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return Response.json({ error: 'CRON_SECRET no está configurado.' }, { status: 501 });
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'No autorizado.' }, { status: 401 });
  }
  try {
    const informe = await rehacerInforme();
    const hoy = fechaEnMadrid(new Date()).fecha;
    return Response.json({ fecha: informe.fecha, alDia: informe.fecha === hoy, jugadores: informe.resumen.jugadores });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
