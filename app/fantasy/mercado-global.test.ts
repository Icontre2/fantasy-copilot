import assert from "node:assert/strict";
import test from "node:test";
import { informeDeMercado, type SerieJugador } from "./mercado-global.ts";

const fechas = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);

function jugador(id: string, valores: number[], extra: Partial<SerieJugador> = {}): SerieJugador {
  return {
    id, name: id, team: "EQ", teamId: "T1", position: "MED", status: "ok", averagePoints: 5, points: 50,
    serie: valores.map((valor, i) => ({ fecha: fechas[i]!, valor })),
    ...extra,
  };
}

/** Sube siempre 100 000 € al día. */
const subeSiempre = (id: string, base = 5_000_000) => jugador(id, fechas.map((_, i) => base + i * 100_000));
/** Baja siempre 50 000 € al día. */
const bajaSiempre = (id: string) => jugador(id, fechas.map((_, i) => 9_000_000 - i * 50_000));

test("hoy, semana, racha y máximos de un jugador que no para de subir", () => {
  const r = informeDeMercado([subeSiempre("A"), bajaSiempre("B")], new Date("2026-12-01T10:00:00Z"))!;
  const a = r.filas.find((f) => f.id === "A")!;
  assert.equal(r.fecha, "2026-11-30");
  assert.equal(a.hoy, 100_000);
  assert.equal(a.semana, 700_000);
  assert.equal(a.racha, 29);
  assert.equal(a.rachaEuros, 2_900_000);
  assert.equal(a.rachaDesde, "2026-11-02");
  assert.equal(a.enMaximos, true);
  assert.equal(a.linea.length, 30);
  assert.equal(a.linea.at(-1), 7_900);
  const b = r.filas.find((f) => f.id === "B")!;
  assert.equal(b.racha, -29);
  assert.equal(b.enMaximos, false);
  assert.deepEqual([r.resumen.suben, r.resumen.bajan, r.resumen.enMaximos], [1, 1, 1]);
});

test("mañana: lo que lleva toda la temporada subiendo se da por subiendo, y se acierta", () => {
  const r = informeDeMercado([subeSiempre("A"), bajaSiempre("B")])!;
  assert.deepEqual(r.manana.suben.map((p) => p.id), ["A"]);
  assert.deepEqual(r.manana.bajan.map((p) => p.id), ["B"]);
  assert.ok(r.manana.suben[0]!.probabilidad > 0.9);
  assert.deepEqual(r.acierto.ayer, { acertados: 2, total: 2 });
  assert.equal(r.acierto.ventana!.acertados, r.acierto.ventana!.total);
});

test("un jugador que alterna no se predice con seguridad", () => {
  const zigzag = jugador("Z", fechas.map((_, i) => 5_000_000 + (i % 2) * 100_000));
  const r = informeDeMercado([subeSiempre("A"), zigzag])!;
  const z = [...r.manana.suben, ...r.manana.bajan].find((p) => p.id === "Z");
  assert.ok(!z || z.probabilidad < 0.2);
});

test("chollo: sube, barato, disponible y con más media por millón; fuera de LaLiga no cuenta", () => {
  const caro = subeSiempre("CARO", 20_000_000);
  const barato = { ...subeSiempre("BARATO", 1_000_000), averagePoints: 6 };
  const lesionado = { ...subeSiempre("LES", 1_000_000), status: "injured", averagePoints: 9 };
  const fuera = { ...subeSiempre("FUERA", 1_000_000), status: "out_of_league" };
  const r = informeDeMercado([caro, barato, lesionado, fuera])!;
  assert.deepEqual(r.chollos, ["BARATO"]);
  assert.equal(r.filas.some((f) => f.id === "FUERA"), false);
});

test("equipos: suma lo que ganan y pierden hoy sus jugadores", () => {
  const r = informeDeMercado([subeSiempre("A"), { ...bajaSiempre("B"), teamId: "T2", team: "OTRO" }])!;
  assert.deepEqual(r.equipos.map((e) => [e.teamId, e.hoy, e.suben, e.bajan]), [["T1", 100_000, 1, 0], ["T2", -50_000, 0, 1]]);
});

test("un recién llegado sin días anteriores no inventa subidas", () => {
  const nuevo = jugador("N", [6_000_000, 6_100_000].map((v) => v), { serie: [{ fecha: "2026-11-29", valor: 6_000_000 }, { fecha: "2026-11-30", valor: 6_100_000 }] });
  const r = informeDeMercado([subeSiempre("A"), nuevo])!;
  const n = r.filas.find((f) => f.id === "N")!;
  assert.equal(n.hoy, 100_000);
  assert.equal(n.semana, 0);
  assert.equal(n.racha, 1);
});

test("sin datos suficientes no hay informe", () => {
  assert.equal(informeDeMercado([]), null);
});
