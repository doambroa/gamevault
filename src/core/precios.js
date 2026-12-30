// Precio de salida (en euros, España) de un juego.
// No hay ninguna base de datos con el precio de lanzamiento de todos los juegos, así que:
//   · Switch y Switch 2 → el precio oficial (sin ofertas) de la tienda de Nintendo en España.
//   · PC, si salió hace menos de tres años → el precio oficial (sin ofertas) de Steam. Los más viejos ya han bajado de precio: no vale.
//   · Lo demás → null: la app enseña el precio habitual de los juegos de esa consola, marcado como aproximado, o el que se ponga a mano.
// Solo se acepta un resultado con exactamente el mismo nombre; si no, mejor sin precio que con el de otro juego.
const { canon } = require('./metacritic');
const limpio = s => canon(String(s || '').replace(/[™®©]/g, '').replace(/['’`´]/g, ''));

/** Tienda donde se puede mirar el precio de los juegos de esa consola, o null */
function tiendaDe(plataforma) {
  const p = String(plataforma || '').toLowerCase();
  if (/switch\s*2|switch2|\bns2\b/.test(p)) return 'switch2';
  if (/switch/.test(p)) return 'switch';
  if (/^\s*pc\b|windows|steam/.test(p)) return 'steam';
  return null;
}
const H = { method: 'GET', headers: { Accept: 'application/json' } };
async function json(http, url) {
  const r = await http(url, H);
  if (r.status !== 200) throw new Error('La tienda respondió ' + r.status);
  return JSON.parse(r.text);
}
const euros = n => { n = Number(n); return Number.isFinite(n) && n > 0 && n < 1000 ? Math.round(n * 100) / 100 : null; };

async function nintendo(http, nombres, sistema) {
  for (const n of nombres) {
    const q = String(n).replace(/[^\p{L}\p{N}' ]+/gu, ' ').trim(); if (!q) continue;
    const d = await json(http, 'https://searching.nintendo-europe.com/es/select?q=' + encodeURIComponent(q) + '&fq=type:GAME&rows=12&wt=json&fl=title,title_extras_txt,system_names_txt,price_regular_f,nsuid_txt');
    const g = ((d.response || {}).docs || []).find(x => (x.system_names_txt || []).includes(sistema)
      && [x.title, ...(x.title_extras_txt || [])].some(t => limpio(t) === limpio(n)));
    if (!g) continue;
    // La ficha puede traer el precio de un lote o de una ampliación: el del juego es el del código 7001…
    const id = (g.nsuid_txt || []).find(i => /^7001\d+$/.test(i));
    let p = null;
    if (id) {
      const r = await json(http, 'https://api.ec.nintendo.com/v1/price?country=ES&lang=es&ids=' + id);
      p = euros((((r.prices || [])[0] || {}).regular_price || {}).raw_value);
    }
    if (p == null && (g.nsuid_txt || []).length <= 1) p = euros(g.price_regular_f);
    if (p != null) return { precio: p, fuente: 'Nintendo' };
  }
  return null;
}
async function steam(http, nombres, fecha, hoy) {
  const t = Date.parse(fecha || ''); if (!t || hoy - t > 3 * 365.25 * 86400000) return null;
  for (const n of nombres) {
    const d = await json(http, 'https://store.steampowered.com/api/storesearch/?cc=es&l=english&term=' + encodeURIComponent(n));
    const g = (d.items || []).find(x => limpio(x.name) === limpio(n) && x.price && x.price.currency === 'EUR');
    const p = g && euros(g.price.initial / 100);
    if (p != null) return { precio: p, fuente: 'Steam' };
  }
  return null;
}
/** @returns { precio, fuente } | null */
async function buscarPrecio(http, { nombre, tituloOriginal, plataforma, fechaLanzamiento }, hoy = Date.now()) {
  const tienda = tiendaDe(plataforma); if (!tienda) return null;
  const nombres = [...new Set([nombre, tituloOriginal].map(x => String(x || '').trim()).filter(Boolean))];
  if (tienda === 'steam') return steam(http, nombres, fechaLanzamiento, hoy);
  return nintendo(http, nombres, tienda === 'switch2' ? 'Nintendo Switch 2' : 'Nintendo Switch');
}
module.exports = { buscarPrecio, tiendaDe };
