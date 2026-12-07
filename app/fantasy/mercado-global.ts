/**
 * El mercado de LALIGA Fantasy entero, día a día: quién sube y baja hoy, en la
 * semana, quién lleva rachas, quién está en máximos, el chollo del día, qué
 * equipos ganan y pierden… y quién seguirá subiendo o bajando mañana.
 *
 * Sale del histórico PÚBLICO de cotizaciones (un punto por jugador y día, tras
 * el cambio de mercado de la madrugada). No depende de tu liga: es el mismo
 * para todo el mundo, y por eso se calcula una vez al día y se guarda.
 *
 * ── La previsión de mañana, y por qué se puede creer (o no) ─────────────────
 * El valor en Fantasy tiene inercia: lo que lleva días subiendo suele seguir
 * subiendo. Se mide cuánta, con la propia temporada: para cada situación
 * (sube/baja, cuántos días lleva, si hoy aceleró o frenó) se cuenta cuántas
 * veces al día siguiente siguió igual. Esa frecuencia ES la probabilidad que se
 * enseña. Y se comprueba hacia atrás: se repite la previsión en cada uno de los
 * últimos días usando SOLO lo que se sabía la víspera, y se cuenta el acierto.
 * Si un día el mercado cambia de comportamiento, ese número lo cantará.
 *
 * Puro: sin red ni base de datos, para poder probarlo.
 */

export type PosicionMercado = "POR" | "DEF" | "MED" | "DEL";

export type SerieJugador = {
  id: string;
  name: string;
  team: string;
  teamId: string;
  position: PosicionMercado;
  image?: string;
  status: string;
  averagePoints: number;
  points: number;
  /** Fecha `YYYY-MM-DD` (hora de Madrid) → valor en euros, en orden. */
  serie: Array<{ fecha: string; valor: number }>;
};

export type Tendencia = "acelera" | "frena" | "sigue";

export type FilaMercado = {
  id: string;
  name: string;
  team: string;
  teamId: string;
  position: PosicionMercado;
  image?: string;
  status: string;
  averagePoints: number;
  points: number;
  valor: number;
  /** Cambio en el último cambio de mercado, en euros. */
  hoy: number;
  /** El mismo cambio sobre el valor de ayer (0,02 = 2 %). */
  hoyPct: number;
  /** Cambio en los últimos siete cambios de mercado. */
  semana: number;
  semanaPct: number;
  /** Días seguidos en la misma dirección (positivo = subiendo). */
  racha: number;
  /** Lo ganado o perdido durante la racha. */
  rachaEuros: number;
  rachaDesde: string | null;
  tendencia: Tendencia;
  enMaximos: boolean;
  /** Últimos 31 valores en MILES de euros, para la línea de 30 días. */
  linea: number[];
};

export type Prevision = { id: string; sube: boolean; probabilidad: number };

export type EquipoMercado = { teamId: string; team: string; hoy: number; suben: number; bajan: number; plantilla: number };

export type InformeMercado = {
  /** Fecha del último cambio de mercado incluido. */
  fecha: string;
  generado: string;
  resumen: { jugadores: number; suben: number; bajan: number; rachaSubiendo: number; rachaBajando: number; enMaximos: number; neto: number };
  filas: FilaMercado[];
  manana: { suben: Prevision[]; bajan: Prevision[] };
  acierto: {
    /** La previsión que se habría hecho ayer, contra lo que pasó hoy. */
    ayer: { acertados: number; total: number } | null;
    /** Lo mismo, sumado en los últimos `dias` cambios de mercado. */
    ventana: { acertados: number; total: number; dias: number } | null;
  };
  chollos: string[];
  equipos: EquipoMercado[];
};

const POR_LADO = 40;
const DIAS_DE_PRUEBA = 21;
const TOPE_CHOLLO = 8_000_000;

const signo = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);

function tramoDeRacha(dias: number): string {
  const n = Math.abs(dias);
  if (n <= 3) return String(n);
  if (n <= 6) return "4-6";
  if (n <= 13) return "7-13";
  return "14+";
}

function tendenciaDe(hoy: number, ayer: number): Tendencia {
  if (signo(hoy) === 0 || signo(hoy) !== signo(ayer)) return "sigue";
  if (Math.abs(hoy) > Math.abs(ayer)) return "acelera";
  if (Math.abs(hoy) < Math.abs(ayer) / 2) return "frena";
  return "sigue";
}

/** Racha que termina en el índice `i` de `valores`: días seguidos con el mismo signo. */
function rachaEn(valores: number[], i: number): number {
  const dir = signo(valores[i]! - (valores[i - 1] ?? valores[i]!));
  if (dir === 0 || i < 1) return 0;
  let dias = 0;
  for (let k = i; k >= 1 && signo(valores[k]! - valores[k - 1]!) === dir; k -= 1) dias += 1;
  return dir * dias;
}

/** La situación de un jugador al cierre del índice `i`: lo que usa la previsión. */
function claveEn(valores: number[], i: number): string | null {
  if (i < 1) return null;
  const racha = rachaEn(valores, i);
  if (racha === 0) return null;
  const tend = tendenciaDe(valores[i]! - valores[i - 1]!, i >= 2 ? valores[i - 1]! - valores[i - 2]! : 0);
  return `${racha > 0 ? "+" : "-"}|${tramoDeRacha(racha)}|${tend}`;
}

/**
 * Las series alineadas por fecha. Un jugador sin punto un día (recién llegado,
 * hueco de LALIGA) arrastra su último valor: no moverse no es un dato falso,
 * es lo que verías en la app ese día.
 */
function alinear(jugadores: SerieJugador[]): { fechas: string[]; valores: Map<string, number[]> } {
  const todas = new Set<string>();
  for (const j of jugadores) for (const p of j.serie) todas.add(p.fecha);
  const fechas = [...todas].sort();
  const valores = new Map<string, number[]>();
  for (const j of jugadores) {
    const porFecha = new Map(j.serie.map((p) => [p.fecha, p.valor]));
    const fila: number[] = [];
    let ultimo: number | undefined;
    for (const f of fechas) {
      const v = porFecha.get(f);
      if (v !== undefined) ultimo = v;
      fila.push(ultimo ?? Number.NaN);
    }
    valores.set(j.id, fila);
  }
  return { fechas, valores };
}

type Conteo = { n: number; siguen: number };

/** Probabilidad suavizada: con pocos casos tira hacia el 50 %, no hacia el 0 o el 100. */
const probabilidad = (c: Conteo | undefined) => ((c?.siguen ?? 0) + 1) / ((c?.n ?? 0) + 2);

/** Cuántas veces siguió igual cada situación, usando transiciones que acaban en o antes del índice `hasta`. */
function contar(valores: Map<string, number[]>, hasta: number): Map<string, Conteo> {
  const conteo = new Map<string, Conteo>();
  for (const fila of valores.values()) {
    for (let t = 2; t <= hasta; t += 1) {
      if (Number.isNaN(fila[t - 2]!)) continue;
      const clave = claveEn(fila, t - 1);
      if (!clave) continue;
      const dir = clave.startsWith("+") ? 1 : -1;
      const c = conteo.get(clave) ?? { n: 0, siguen: 0 };
      c.n += 1;
      if (signo(fila[t]! - fila[t - 1]!) === dir) c.siguen += 1;
      conteo.set(clave, c);
    }
  }
  return conteo;
}

/** La previsión para el día siguiente al índice `i`, con lo que se sabía entonces. */
function prever(valores: Map<string, number[]>, ids: string[], i: number, conteo: Map<string, Conteo>): { suben: Prevision[]; bajan: Prevision[] } {
  const candidatos: Array<Prevision & { fuerza: number }> = [];
  for (const id of ids) {
    const fila = valores.get(id)!;
    if (Number.isNaN(fila[i - 1] ?? Number.NaN)) continue;
    const clave = claveEn(fila, i);
    if (!clave) continue;
    candidatos.push({
      id,
      sube: clave.startsWith("+"),
      probabilidad: probabilidad(conteo.get(clave)),
      fuerza: Math.abs(fila[i]! - fila[i - 1]!),
    });
  }
  const orden = (a: { probabilidad: number; fuerza: number }, b: { probabilidad: number; fuerza: number }) =>
    b.probabilidad - a.probabilidad || b.fuerza - a.fuerza;
  const limpiar = ({ id, sube, probabilidad: p }: Prevision) => ({ id, sube, probabilidad: Math.round(p * 1000) / 1000 });
  return {
    suben: candidatos.filter((c) => c.sube).sort(orden).slice(0, POR_LADO).map(limpiar),
    bajan: candidatos.filter((c) => !c.sube).sort(orden).slice(0, POR_LADO).map(limpiar),
  };
}

function aciertos(valores: Map<string, number[]>, prevision: { suben: Prevision[]; bajan: Prevision[] }, i: number) {
  let acertados = 0;
  let total = 0;
  for (const p of [...prevision.suben, ...prevision.bajan]) {
    const fila = valores.get(p.id)!;
    total += 1;
    if (signo(fila[i]! - fila[i - 1]!) === (p.sube ? 1 : -1)) acertados += 1;
  }
  return { acertados, total };
}

export function informeDeMercado(jugadores: SerieJugador[], ahora: Date = new Date()): InformeMercado | null {
  const vivos = jugadores.filter((j) => j.status !== "out_of_league" && j.serie.length > 0);
  const { fechas, valores } = alinear(vivos);
  const ultimo = fechas.length - 1;
  if (ultimo < 2) return null;
  const ids = vivos.map((j) => j.id);

  const filas: FilaMercado[] = vivos.map((j) => {
    const fila = valores.get(j.id)!;
    const v = fila[ultimo]!;
    const ayer = fila[ultimo - 1]!;
    const hace7 = fila[Math.max(0, ultimo - 7)]!;
    const hoy = Number.isNaN(ayer) ? 0 : v - ayer;
    const semana = Number.isNaN(hace7) ? 0 : v - hace7;
    const racha = Number.isNaN(ayer) ? 0 : rachaEn(fila, ultimo);
    const inicio = ultimo - Math.abs(racha);
    const maximo = Math.max(...fila.filter((x) => !Number.isNaN(x)));
    return {
      id: j.id,
      name: j.name,
      team: j.team,
      teamId: j.teamId,
      position: j.position,
      image: j.image,
      status: j.status,
      averagePoints: j.averagePoints,
      points: j.points,
      valor: v,
      hoy,
      hoyPct: ayer > 0 ? hoy / ayer : 0,
      semana,
      semanaPct: hace7 > 0 ? semana / hace7 : 0,
      racha,
      rachaEuros: racha === 0 ? 0 : v - fila[inicio]!,
      rachaDesde: racha === 0 ? null : fechas[inicio + 1] ?? null,
      tendencia: tendenciaDe(hoy, Number.isNaN(fila[ultimo - 2]!) ? 0 : ayer - fila[ultimo - 2]!),
      enMaximos: hoy > 0 && v >= maximo,
      linea: fila.slice(-31).filter((x) => !Number.isNaN(x)).map((x) => Math.round(x / 1000)),
    };
  });

  // Mañana: con todo lo que se sabe hoy.
  const manana = prever(valores, ids, ultimo, contar(valores, ultimo));

  // Comprobación hacia atrás: la previsión de cada día, contra el siguiente.
  let ayer: { acertados: number; total: number } | null = null;
  let suma = { acertados: 0, total: 0 };
  let dias = 0;
  for (let i = ultimo - 1; i >= Math.max(2, ultimo - DIAS_DE_PRUEBA); i -= 1) {
    const r = aciertos(valores, prever(valores, ids, i, contar(valores, i)), i + 1);
    if (r.total === 0) continue;
    if (i === ultimo - 1) ayer = r;
    suma = { acertados: suma.acertados + r.acertados, total: suma.total + r.total };
    dias += 1;
  }

  const chollos = filas
    .filter((f) => f.hoy > 0 && f.valor <= TOPE_CHOLLO && f.status === "ok" && f.averagePoints > 0)
    .sort((a, b) => b.averagePoints / b.valor - a.averagePoints / a.valor)
    .slice(0, 5)
    .map((f) => f.id);

  const porEquipo = new Map<string, EquipoMercado>();
  for (const f of filas) {
    const e = porEquipo.get(f.teamId) ?? { teamId: f.teamId, team: f.team, hoy: 0, suben: 0, bajan: 0, plantilla: 0 };
    e.hoy += f.hoy;
    e.plantilla += f.valor;
    if (f.hoy > 0) e.suben += 1;
    if (f.hoy < 0) e.bajan += 1;
    porEquipo.set(f.teamId, e);
  }

  return {
    fecha: fechas[ultimo]!,
    generado: ahora.toISOString(),
    resumen: {
      jugadores: filas.length,
      suben: filas.filter((f) => f.hoy > 0).length,
      bajan: filas.filter((f) => f.hoy < 0).length,
      rachaSubiendo: filas.filter((f) => f.racha >= 3).length,
      rachaBajando: filas.filter((f) => f.racha <= -3).length,
      enMaximos: filas.filter((f) => f.enMaximos).length,
      neto: filas.reduce((s, f) => s + f.hoy, 0),
    },
    filas,
    manana,
    acierto: { ayer, ventana: dias > 0 ? { ...suma, dias } : null },
    chollos,
    equipos: [...porEquipo.values()].sort((a, b) => b.hoy - a.hoy),
  };
}
