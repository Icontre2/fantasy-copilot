import assert from 'node:assert/strict';
import test from 'node:test';
import { fechaEnMadrid, hayQueRehacer } from './cuando.ts';

test('la fecha es la de Madrid, no la UTC', () => {
  // 23:40 UTC del 6 de diciembre = 00:40 del 7 en Madrid (invierno, UTC+1)
  assert.deepEqual(fechaEnMadrid(new Date('2026-12-06T23:40:00Z')), { fecha: '2026-12-07', minutos: 40 });
});

test('no se rehace si el informe ya es de hoy', () => {
  assert.equal(hayQueRehacer({ fecha: '2026-12-07', generado: '2026-12-06T23:35:00Z' }, new Date('2026-12-07T15:00:00Z')), false);
});

test('se rehace si en Madrid ya es otro día y han pasado las 00:30', () => {
  const informe = { fecha: '2026-12-06', generado: '2026-12-06T10:00:00Z' };
  assert.equal(hayQueRehacer(informe, new Date('2026-12-06T23:20:00Z')), false); // 00:20 en Madrid
  assert.equal(hayQueRehacer(informe, new Date('2026-12-06T23:31:00Z')), true); // 00:31 en Madrid
});

test('si LALIGA tarda, no se reintenta más de una vez cada 20 minutos', () => {
  const informe = { fecha: '2026-12-06', generado: '2026-12-07T08:00:00Z' };
  assert.equal(hayQueRehacer(informe, new Date('2026-12-07T08:10:00Z')), false);
  assert.equal(hayQueRehacer(informe, new Date('2026-12-07T08:21:00Z')), true);
});
