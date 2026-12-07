import assert from "node:assert/strict";
import test from "node:test";
import { cambioHastaJornada, cambiosHasta, consejoDeVenta, cortePuntosPorMillon, etiquetasDeMercado, subidaPrevia } from "./consejos.ts";
import type { FilaMercado } from "./mercado-global.ts";

function fila(linea: number[], extra: Partial<FilaMercado> = {}): FilaMercado {
  const d = linea.map((v, i) => (i ? v - linea[i - 1]! : 0));
  const ultimo = d.at(-1)! * 1000;
  let racha = 0;
  for (let i = d.length - 1; i >= 1 && Math.sign(d[i]!) === Math.sign(d.at(-1)!) && d[i] !== 0; i -= 1) racha += Math.sign(d[i]!);
  return {
    id: "1", name: "X", team: "EQ", teamId: "T", position: "MED", status: "ok", averagePoints: 5, points: 50,
    valor: linea.at(-1)! * 1000, hoy: ultimo, hoyPct: 0, semana: 0, semanaPct: 0, racha, rachaEuros: 0, rachaDesde: null,
    tendencia: "sigue", enMaximos: false, linea, ...extra,
  };
}

test("subida previa: días subiendo antes del último cambio", () => {
  assert.equal(subidaPrevia([10, 11, 12, 13, 12]), 3);
  assert.equal(subidaPrevia([10, 9, 8]), 0);
});

test("ha girado: venía subiendo y hoy baja", () => {
  assert.deepEqual(consejoDeVenta(fila([10, 11, 12, 13, 12]), false), { accion: "vender", texto: "Ha girado: toca venderlo" });
  assert.equal(consejoDeVenta(fila([10, 11, 12, 13, 12]), true)?.accion, "sustituto");
});

test("baja todos los días: si juega, sustituto; si no, a la venta", () => {
  assert.equal(consejoDeVenta(fila([20, 19, 18, 17]), false)?.texto, "Baja 3 días seguidos: a la venta");
  assert.equal(consejoDeVenta(fila([20, 19, 18, 17]), true)?.texto, "Baja 3 días seguidos: búscale sustituto");
});

test("si mañana se espera que suba con seguridad, no se aconseja vender", () => {
  assert.equal(consejoDeVenta(fila([20, 19, 18, 17]), false, { id: "1", sube: true, probabilidad: 0.9 }), null);
});

test("un jugador que sube no tiene consejo de venta (salvo máximos sin jugar)", () => {
  assert.equal(consejoDeVenta(fila([10, 11, 12]), false), null);
  assert.equal(consejoDeVenta(fila([10, 11, 12], { enMaximos: true }), false)?.accion, "vender");
  assert.equal(consejoDeVenta(fila([10, 11, 12], { enMaximos: true }), true), null);
});

test("cambios de mercado hasta la jornada: medianoches de Madrid", () => {
  const ahora = new Date("2026-12-07T15:00:00Z");
  assert.equal(cambiosHasta("2026-12-11T20:00:00Z", ahora), 4);
  assert.equal(cambiosHasta("2026-12-06T20:00:00Z", ahora), 0);
  assert.equal(cambiosHasta(null, ahora), null);
});

test("hasta la jornada: ritmo de los tres últimos días por los cambios que quedan", () => {
  assert.equal(cambioHastaJornada(fila([10, 11, 12, 13]), 4), 4000);
  assert.equal(cambioHastaJornada(fila([10, 12, 11]), 4), null); // sin racha, sin ritmo
});

test("etiquetas: pujar hoy, espera, chollo y máximos", () => {
  const f = fila([2000, 2100], { averagePoints: 6 });
  assert.deepEqual(etiquetasDeMercado(f, { id: "1", sube: true, probabilidad: 0.95 }, 2).map((e) => e.id), ["pujar", "chollo"]);
  assert.deepEqual(etiquetasDeMercado(f, { id: "1", sube: false, probabilidad: 0.95 }, 10).map((e) => e.id), ["esperar"]);
  assert.deepEqual(etiquetasDeMercado(f, { id: "1", sube: true, probabilidad: 0.5 }, null), []);
});

test("corte de chollo: percentil 75 de puntos por millón", () => {
  const filas = [1, 2, 3, 4].map((m) => fila([1000, 1000 * 1], { valor: 1e6, averagePoints: m }));
  assert.equal(cortePuntosPorMillon(filas), 4);
  assert.equal(cortePuntosPorMillon(filas.slice(0, 2)), null);
});
