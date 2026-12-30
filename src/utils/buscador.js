/* Buscador de juegos de toda la app: primero IGDB (a través del servidor) y, solo si no está disponible
 * —sin configurar, sin conexión con el servidor o sin haber entrado con la cuenta—, RAWG como hasta ahora.
 * Los resultados tienen la misma forma vengan de donde vengan (la de RAWG), así que las pantallas no distinguen. */
import * as rawg from './rawg';
import { getAccount, igdbBuscar } from '../community/account';

export const rawgToJuego = d => (d._juego ? { ...d._juego } : rawg.rawgToJuego(d));

const vistos = new Map();        // resultados de IGDB ya recibidos: traen todos los datos, no hace falta pedir la ficha
let sinIgdbHasta = 0;            // si no responde, no se insiste en cada tecla
export const reintentarIgdb = () => { sinIgdbHasta = 0; };

const deIgdb = j => {
  const g = {
    id: j.id, name: j.nombre, released: j.fecha, background_image: j.portada || j.capturas[0] || null,
    genres: j.genero ? [{ name: j.genero }] : [], developers: j.desarrolladora ? [{ name: j.desarrolladora }] : [],
    platforms: (j.plataformas || []).map(n => ({ platform: { name: n } })), description_raw: j.descripcion || '',
    capturas: j.portada ? j.capturas : j.capturas.slice(1), fuente: 'IGDB',
    _juego: { nombre: j.nombre, genero: j.genero, desarrolladora: j.desarrolladora, fechaLanzamiento: j.fecha,
      imagenes: j.portada ? [j.portada] : [], _rawgId: j.id, _description: (j.descripcion || '').slice(0, 400) || null },
  };
  if (vistos.size > 400) vistos.clear();
  vistos.set(g.id, g);
  return g;
};

/** Busca por nombre. consola = clave de data/consolas («switch-2»…) para traer solo juegos de esa consola */
export async function searchGames(q, n = 12, consola = null) {
  if (Date.now() >= sinIgdbHasta && getAccount().me) {
    try {
      const r = await igdbBuscar(q, consola, n);
      const l = (r.juegos || []).map(deIgdb);
      if (l.length || consola) return l;       // con consola y sin resultados, la pantalla vuelve a buscar en todas
    } catch (e) { sinIgdbHasta = Date.now() + (e.status === 412 ? 600000 : 60000); }
  }
  return rawg.searchGames(q, n, consola ? rawg.PLATAFORMA_RAWG[consola] || null : null);
}
export const getGameDetails = async id => vistos.get(id) || rawg.getGameDetails(id);
export const getGameScreenshots = async id => (vistos.has(id) ? vistos.get(id).capturas : rawg.getGameScreenshots(id));
/** De dónde salen unos resultados (para decirlo en la lista) */
export const fuenteDe = l => (l?.[0]?.fuente || 'RAWG');

const aCaratula = g => ({ rawgId: g.id, title: g.name, coverUrl: g.background_image, released: g.released });
/** Carátulas para elegir: las de IGDB (con un par de capturas de los primeros) y después las de RAWG */
export async function getCoversForGame(name) {
  const l = await searchGames(name, 16);
  if (fuenteDe(l) !== 'IGDB') return l.filter(g => g.background_image).map(aCaratula);
  const res = [];
  l.filter(g => g.background_image).forEach((g, i) => {
    res.push(aCaratula(g));
    if (i < 3) g.capturas.slice(0, 2).forEach((u, k) => res.push({ ...aCaratula(g), rawgId: `${g.id}-${k}`, coverUrl: u }));
  });
  try { res.push(...(await rawg.searchGames(name, 8)).filter(g => g.background_image).map(aCaratula)); } catch {}
  return res;
}
export async function autofillJuego(name, consola = null) {
  let l = await searchGames(name, 5, consola);
  if (!l.length && consola) l = await searchGames(name, 5);
  if (!l.length) return null;
  const [d, caps] = await Promise.all([getGameDetails(l[0].id), getGameScreenshots(l[0].id)]);
  const base = rawgToJuego(d);
  base.imagenes = [...(d.background_image ? [d.background_image] : []), ...caps.slice(0, 3)];
  return base;
}
