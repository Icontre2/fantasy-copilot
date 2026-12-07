/**
 * ¿Toca rehacer el informe de mercado?
 *
 * LALIGA cambia los valores una vez al día, de madrugada (hacia las 00:15 en
 * Madrid). El informe guardado lleva la fecha de su último cambio. Si en Madrid
 * ya es un día posterior y han pasado las 00:30, debería haber uno nuevo.
 *
 * Para no martillear a LALIGA si ese día tarda en publicarlo, no se reintenta
 * más de una vez cada 20 minutos (cuenta desde `generado`).
 */
const MARGEN_MS = 20 * 60_000;

export function fechaEnMadrid(ahora: Date): { fecha: string; minutos: number } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? '00';
  return { fecha: `${v('year')}-${v('month')}-${v('day')}`, minutos: Number(v('hour')) * 60 + Number(v('minute')) };
}

export function hayQueRehacer(informe: { fecha: string; generado: string }, ahora: Date): boolean {
  const { fecha, minutos } = fechaEnMadrid(ahora);
  const esperada = minutos >= 30 ? fecha : null;
  if (!esperada || informe.fecha >= esperada) return false;
  const generado = Date.parse(informe.generado);
  return Number.isNaN(generado) || ahora.getTime() - generado >= MARGEN_MS;
}
