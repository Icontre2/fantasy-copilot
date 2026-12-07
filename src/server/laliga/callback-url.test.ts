import assert from 'node:assert/strict';
import test from 'node:test';
import { extraerCallback } from './callback-url.ts';

const URL_OK = 'authredirect://com.lfp.laligafantasy?state=abc&code=eyJraWQiOi.x-y_z';
const WEB_OK = 'https://jwt.ms/?state=abc&code=eyJraWQiOi.x-y_z';

test('acepta la dirección de la app sola', () => {
  assert.deepEqual(extraerCallback(`  ${URL_OK}  `), { url: URL_OK, vuelta: 'app' });
});

test('la saca de la frase de la consola de Chrome', () => {
  const frase = `Failed to launch '${URL_OK}' because the scheme does not have a registered handler.`;
  assert.deepEqual(extraerCallback(frase), { url: URL_OK, vuelta: 'app' });
});

test('quita un punto final pegado', () => {
  assert.equal(extraerCallback(`${URL_OK}.`)?.url, URL_OK);
});

test('acepta la vuelta web de jwt.ms, también sin https ni con #', () => {
  assert.deepEqual(extraerCallback(WEB_OK), { url: WEB_OK, vuelta: 'web' });
  assert.equal(extraerCallback('https://jwt.ms/#state=abc&code=xyz')?.url, 'https://jwt.ms/?state=abc&code=xyz');
});

test('acepta solo el trozo code=…', () => {
  assert.deepEqual(extraerCallback('state=abc&code=xyz'), { url: 'https://jwt.ms/?state=abc&code=xyz', vuelta: 'web' });
});

test('rechaza lo que no es la vuelta del login oficial', () => {
  assert.equal(extraerCallback('https://example.com/?code=1'), null);
  assert.equal(extraerCallback('authredirect://otra.app?x=1'), null);
  assert.equal(extraerCallback(''), null);
});
