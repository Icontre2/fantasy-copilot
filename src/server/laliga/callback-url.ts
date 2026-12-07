/**
 * Saca la dirección de vuelta del login oficial de LALIGA de lo que pegue el
 * usuario.
 *
 * LALIGA ya no deja entrar con email y contraseña desde apps externas. Su login
 * solo devuelve a direcciones registradas, y dos sirven:
 *   - `https://jwt.ms/?code=…` (vuelta «web»): la página se queda abierta con el
 *     código en la barra de direcciones. Es la buena: vale en móvil y ordenador.
 *   - `authredirect://com.lfp.laligafantasy?code=…` (vuelta de su app): en un
 *     ordenador no abre nada; Chrome la escribe en la consola («Failed to
 *     launch 'authredirect://…'»). Se sigue aceptando.
 * Se acepta la dirección sola, la frase de la consola o solo el trozo `code=…`.
 */
export type VueltaLaliga = 'web' | 'app';

export type Callback = { url: string; vuelta: VueltaLaliga };

const PATRON_APP = /authredirect:\/\/com\.lfp\.laligafantasy[^\s'"<>`]*/i;
const PATRON_WEB = /https?:\/\/(?:www\.)?jwt\.ms\/?[^\s'"<>`]*/i;
const PATRON_TROZO = /(?:^|[?#&\s])((?:state=[^\s&'"<>]+&)?code=[^\s&'"<>]+(?:&[^\s'"<>]*)?)/i;

const limpiar = (url: string) => url.replace(/[.…,;)]+$/, '');

export function extraerCallback(texto: string): Callback | null {
  const t = texto.trim();
  const app = PATRON_APP.exec(t);
  if (app) return { url: limpiar(app[0]), vuelta: 'app' };
  const web = PATRON_WEB.exec(t);
  // jwt.ms a veces deja el código tras «#» en vez de «?»: se trata igual.
  if (web) return { url: limpiar(web[0]).replace(/^(https?:\/\/(?:www\.)?jwt\.ms)\/?#/i, '$1/?'), vuelta: 'web' };
  // El trozo suelto solo si no es otra dirección entera (p. ej. example.com/?code=).
  const trozo = t.includes('://') ? null : PATRON_TROZO.exec(t);
  if (trozo) return { url: `https://jwt.ms/?${limpiar(trozo[1]!)}`, vuelta: 'web' };
  return null;
}
