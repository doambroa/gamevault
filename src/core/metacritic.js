// Nota de Metacritic de un juego, a partir de los resultados de búsqueda de RAWG (que la traen en «metacritic»).
// Solo se acepta un resultado que sea claramente ese juego: mismo nombre (sin mayúsculas, acentos ni signos,
// y sin coletillas como «Remastered», «Edition»… cuando lo demás coincide) o un nombre que contiene al otro
// con el año de salida a ±1. Si no, mejor sin nota que con la de otro juego.

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/\b(the|el|la|los|las)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const NUMS = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16' };
const canon = s => norm(s).split(' ').map(w => NUMS[w] || w).join(' ');
const COLETILLAS = /\b(remastered|remaster|hd|definitive|edition|deluxe|complete|goty|game of the year|director s cut|royal|anniversary|collection|nintendo switch|switch|for|version)\b/g;
const suelto = s => canon(s).replace(COLETILLAS, ' ').replace(/\s+/g, ' ').trim();
const anio = f => { const m = String(f || '').match(/^(\d{4})/); return m ? Number(m[1]) : null; };

// Si lo que sobra en el nombre más largo lleva un número («Baldur's Gate» / «… 3», «Monaco» / «Monaco 2»,
// «Bayonetta» / «8-Bit Bayonetta»), es otra entrega de la saga: no vale
function otraEntrega(a, b) {
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  const sobra = largo.replace(corto.trim(), ' ').replace(/\b(19|20)\d\d\b/g, ' ');   // «(1998)» es el año, no una entrega
  return /\b\d+\b/.test(sobra);
}

/**
 * @param results  resultados de https://api.rawg.io/api/games?search=…
 * @param juego    { nombre, tituloOriginal?, fechaLanzamiento? }
 * @returns { score, nombre, rawgId } | null  (score puede ser null si RAWG no tiene nota para ese juego)
 */
function elegirMetacritic(results, juego) {
  const nombres = [juego.nombre, juego.tituloOriginal].filter(Boolean);
  const year = anio(juego.fechaLanzamiento);
  const cand = (results || []).filter(g => g && g.name);
  // si sabemos el año, solo cuadra un resultado con año y a ±1 (los que no tienen fecha quedan para el final)
  const cerca = g => year == null || (anio(g.released) != null && Math.abs(anio(g.released) - year) <= 1);
  const res = g => ({ score: Number.isFinite(g.metacritic) ? g.metacritic : null, nombre: g.name, rawgId: g.id });
  // 1) nombre igual
  for (const n of nombres) { const g = cand.find(g => canon(g.name) === canon(n) && cerca(g)); if (g) return res(g); }
  // 2) igual sin coletillas («… Remastered», «… Deluxe Edition»)
  for (const n of nombres) { const g = cand.find(g => suelto(g.name) && suelto(g.name) === suelto(n) && cerca(g)); if (g) return res(g); }
  // 3) uno contiene al otro (palabras enteras) y el año cuadra
  if (year != null) for (const n of nombres) {
    const a = ' ' + canon(n) + ' ';
    const g = cand.find(g => { const b = ' ' + canon(g.name) + ' '; return (a.includes(b) || b.includes(a)) && !otraEntrega(a, b) && Math.min(a.length, b.length) >= 6 && anio(g.released) != null && Math.abs(anio(g.released) - year) <= 1; });
    if (g) return res(g);
  }
  // 4) último recurso: mismo nombre aunque el año no cuadre (fecha mal puesta en la colección), si solo hay uno así
  for (const n of nombres) { const l = cand.filter(g => canon(g.name) === canon(n)); if (l.length === 1 || (l.length && year == null)) return res(l[0]); }
  return null;
}

// Color como en Metacritic: verde ≥ 75, amarillo 50–74, rojo < 50
const colorMetacritic = n => (n == null ? null : n >= 75 ? 'verde' : n >= 50 ? 'amarillo' : 'rojo');

module.exports = { elegirMetacritic, colorMetacritic, canon };
