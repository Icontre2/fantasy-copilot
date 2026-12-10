import assert from "node:assert/strict";
import test from "node:test";
import { simularVentas } from "./simulador.ts";
import type { PlayerWithProbability } from "./types.ts";

let n = 0;
const j = (position: string, averagePoints: number, marketValue = 1_000_000): PlayerWithProbability =>
  ({ id: `${position}${++n}`, name: `${position}${n}`, team: "X", position, marketValue, points: 0, averagePoints, status: "ok", lineupProbability: 100 }) as PlayerWithProbability;

function plantilla() {
  n = 0;
  return [j("POR", 5), j("POR", 2), j("DEF", 6), j("DEF", 5), j("DEF", 4), j("DEF", 3), j("DEF", 1), j("MED", 7), j("MED", 6), j("MED", 5), j("MED", 2), j("DEL", 9, 5_000_000), j("DEL", 8), j("DEL", 1)];
}

test("vender a un suplente: entra dinero y el once no pierde nada", () => {
  const p = plantilla();
  const s = simularVentas(p, new Set(["DEF7"]), 10_000_000, null, null);
  assert.equal(s.ingresos, 1_000_000);
  assert.equal(s.cajaFinal, 11_000_000);
  assert.equal(s.antes, s.despues);
});

test("vender a un titular: el once pierde puntos esperados", () => {
  const p = plantilla();
  const s = simularVentas(p, new Set(["DEL12"]), null, null, null);
  assert.equal(s.ingresos, 5_000_000);
  assert.equal(s.cajaFinal, null);
  assert.ok(s.despues! < s.antes!);
});

test("sin portero no hay once", () => {
  const p = plantilla();
  assert.equal(simularVentas(p, new Set(["POR1", "POR2"]), 0, null, null).despues, null);
});
