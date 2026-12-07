/**
 * «Los próximos días»: lo que pasa en Fantasy desde hoy hasta la próxima
 * jornada, en orden. Puro, para poder probarlo.
 *
 * Reglas de LALIGA Fantasy que usa:
 *  - Las cláusulas se cierran 24 h antes del primer partido de la jornada y no
 *    se abren hasta que empieza.
 *  - Con saldo negativo al empezar la jornada, la jornada puntúa cero.
 */
export type Hito = { cuando: string; titulo: string; texto: string };

export function agenda(
  proxima: { week: number; inicio: string | null } | undefined,
  finEnCurso: string | null | undefined,
  enCurso: number | null,
  ahora: Date,
): Hito[] {
  const hitos: Hito[] = [];
  const t = ahora.getTime();
  if (finEnCurso && Date.parse(finEnCurso) > t && enCurso !== null) {
    hitos.push({ cuando: finEnCurso, titulo: `Acaba la jornada ${enCurso}`, texto: "Hora aproximada: el último partido más dos horas. Después se cierran sus puntos." });
  }
  if (proxima?.inicio) {
    const inicio = Date.parse(proxima.inicio);
    const cierre = inicio - 24 * 3_600_000;
    if (cierre > t) {
      hitos.push({ cuando: new Date(cierre).toISOString(), titulo: "Se cierran las cláusulas", texto: "Hasta que empiece la jornada nadie puede clausular: lo que quieras pagar, antes de esta hora." });
    }
    if (inicio > t) {
      hitos.push({ cuando: proxima.inicio, titulo: `Empieza la jornada ${proxima.week}`, texto: "Saldo en positivo (si no, la jornada puntúa cero) y el once revisado antes." });
    }
  }
  return hitos.sort((a, b) => Date.parse(a.cuando) - Date.parse(b.cuando));
}
