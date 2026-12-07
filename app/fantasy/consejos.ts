import type { FilaMercado, InformeMercado, Prevision } from "./mercado-global.ts";

/**
 * Consejos que salen del mercado de LALIGA (`mercado-global.ts`): a quién
 * vender de tu plantilla, qué etiquetas lleva cada jugador del mercado de tu
 * liga y cuánto se espera que suba hasta la próxima jornada.
 *
 * Todos son reglas a la vista, no una caja negra: cada consejo dice en su texto
 * por qué sale. Puro, para poder probarlo.
 */

export type ContextoMercado = {
  filas: Map<string, FilaMercado>;
  manana: Map<string, Prevision>;
  fecha: string;
};

export function contextoDe(informe: InformeMercado): ContextoMercado {
  return {
    filas: new Map(informe.filas.map((f) => [f.id, f])),
    manana: new Map([...informe.manana.suben, ...informe.manana.bajan].map((p) => [p.id, p])),
    fecha: informe.fecha,
  };
}

/** Cambios diarios a partir de la línea de 30 días (que va en miles de euros). */
function cambios(linea: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < linea.length; i += 1) out.push((linea[i]! - linea[i - 1]!) * 1000);
  return out;
}

/** Días seguidos subiendo justo ANTES del último cambio (para saber si «ha girado»). */
export function subidaPrevia(linea: number[]): number {
  const d = cambios(linea);
  let dias = 0;
  for (let i = d.length - 2; i >= 0 && d[i]! > 0; i -= 1) dias += 1;
  return dias;
}

/**
 * Cuántos cambios de mercado quedan hasta que empiece la jornada. LALIGA cambia
 * los valores cada madrugada, así que son las medianoches (de Madrid) que hay
 * entre hoy y el día del primer partido.
 */
export function cambiosHasta(inicio: string | null | undefined, ahora: Date): number | null {
  if (!inicio) return null;
  const t = Date.parse(inicio);
  if (Number.isNaN(t)) return null;
  const dia = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  const a = Date.parse(`${dia(ahora)}T00:00:00Z`);
  const b = Date.parse(`${dia(new Date(t))}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Lo que se espera que gane (o pierda) hasta la jornada: su ritmo de los
 * últimos tres días, por los cambios que quedan. Solo si lleva al menos dos días
 * en la misma dirección; si no, no hay ritmo que extrapolar y se dice `null`.
 */
export function cambioHastaJornada(fila: FilaMercado, cambiosRestantes: number | null): number | null {
  if (cambiosRestantes === null) return null;
  if (cambiosRestantes === 0) return 0;
  if (Math.abs(fila.racha) < 2) return null;
  const ultimos = cambios(fila.linea).slice(-3);
  if (ultimos.length === 0) return null;
  const ritmo = ultimos.reduce((s, x) => s + x, 0) / ultimos.length;
  return Math.round(ritmo * cambiosRestantes);
}

export type ConsejoDeVenta = {
  /** `vender`: fuera. `sustituto`: no lo vendas a ciegas, busca antes quien lo cubra. */
  accion: "vender" | "sustituto";
  texto: string;
};

/**
 * ¿Hay que vender a este jugador tuyo? Reglas:
 *  - Venía subiendo 3+ días y hoy baja → «ha girado»: lo ganado se empieza a perder.
 *  - Lleva 3+ días bajando → si no juega en tu once, a la venta; si juega,
 *    búscale sustituto antes.
 *  - Está en máximos de la temporada y no juega en tu once → buen momento.
 * Si mañana se prevé que vuelva a subir con mucha seguridad, no se aconseja vender.
 */
export function consejoDeVenta(fila: FilaMercado | undefined, enOnce: boolean, manana?: Prevision): ConsejoDeVenta | null {
  if (!fila) return null;
  if (manana?.sube && manana.probabilidad >= 0.8) return null;
  if (fila.hoy < 0 && fila.racha === -1 && subidaPrevia(fila.linea) >= 3) {
    return { accion: enOnce ? "sustituto" : "vender", texto: enOnce ? "Ha girado: búscale sustituto" : "Ha girado: toca venderlo" };
  }
  if (fila.racha <= -3) {
    return enOnce
      ? { accion: "sustituto", texto: `Baja ${-fila.racha} días seguidos: búscale sustituto` }
      : { accion: "vender", texto: `Baja ${-fila.racha} días seguidos: a la venta` };
  }
  if (fila.enMaximos && !enOnce) return { accion: "vender", texto: "En máximos y no juega en tu once: buen momento" };
  return null;
}

export type Etiqueta = { id: "pujar" | "chollo" | "esperar" | "maximos"; texto: string };

/**
 * Etiquetas de un jugador del mercado de tu liga:
 *  - «Pujar hoy»: se prevé que mañana suba (≥ 80 %). Mañana costará más.
 *  - «Espera»: se prevé que mañana baje (≥ 80 %). Mañana costará menos.
 *  - «Chollo»: sube hoy, está disponible y da más puntos por millón que la
 *    mayoría de los que están a la venta (`cortePpm`, ver `cortePuntosPorMillon`).
 *  - «En máximos»: vale más que nunca esta temporada.
 */
export function etiquetasDeMercado(fila: FilaMercado | undefined, manana: Prevision | undefined, cortePpm: number | null): Etiqueta[] {
  if (!fila) return [];
  const out: Etiqueta[] = [];
  if (manana && manana.probabilidad >= 0.8) out.push(manana.sube ? { id: "pujar", texto: "Pujar hoy" } : { id: "esperar", texto: "Espera: bajará" });
  if (cortePpm !== null && fila.hoy > 0 && fila.status === "ok" && fila.valor > 0 && fila.averagePoints / (fila.valor / 1e6) >= cortePpm) {
    out.push({ id: "chollo", texto: "Chollo" });
  }
  if (fila.enMaximos) out.push({ id: "maximos", texto: "En máximos" });
  return out;
}

/** El corte de «chollo»: el percentil 75 de puntos de media por millón entre los que están a la venta. */
export function cortePuntosPorMillon(filas: Array<FilaMercado | undefined>): number | null {
  const ppm = filas
    .filter((f): f is FilaMercado => !!f && f.valor > 0 && f.averagePoints > 0)
    .map((f) => f.averagePoints / (f.valor / 1e6))
    .sort((a, b) => a - b);
  if (ppm.length < 4) return null;
  return ppm[Math.floor(ppm.length * 0.75)]!;
}
