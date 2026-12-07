import assert from "node:assert/strict";
import test from "node:test";
import { agenda } from "./agenda.ts";

const ahora = new Date("2026-12-07T15:00:00Z");

test("jornada en curso: fin, cierre de cláusulas e inicio de la siguiente, en orden", () => {
  const h = agenda({ week: 16, inicio: "2026-12-11T20:00:00Z" }, "2026-12-07T22:00:00Z", 15, ahora);
  assert.deepEqual(h.map((x) => x.titulo), ["Acaba la jornada 15", "Se cierran las cláusulas", "Empieza la jornada 16"]);
  assert.equal(h[1]!.cuando, "2026-12-10T20:00:00.000Z");
});

test("lo que ya pasó no sale", () => {
  const h = agenda({ week: 16, inicio: "2026-12-08T10:00:00Z" }, "2026-12-07T10:00:00Z", 15, ahora);
  assert.deepEqual(h.map((x) => x.titulo), ["Empieza la jornada 16"]);
});

test("sin calendario no se inventa nada", () => {
  assert.deepEqual(agenda(undefined, null, null, ahora), []);
});
