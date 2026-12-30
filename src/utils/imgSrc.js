/**
 * imgSrc(path) — convierte cualquier ruta de imagen en una URL válida para <img src>
 *
 * Electron bloquea file:// desde el renderer (CSP).
 * Usamos el protocolo "localimg://" registrado en main.js para servir ficheros locales.
 *
 * Ejemplos de entrada y salida:
 *   "https://rawg.io/img.jpg"           → sin cambios (URL remota)
 *   "data:image/png;base64,..."         → sin cambios (data URI)
 *   "C:\Users\usuario\AppData\img.jpg"   → "localimg://C:/Users/usuario/AppData/img.jpg"
 *   "C:/Users/usuario/AppData/img.jpg"   → "localimg://C:/Users/usuario/AppData/img.jpg"
 *   "localimg://C:/..."                 → sin cambios (ya procesada)
 */
export function imgSrc(p) {
  if (!p) return null;

  // Ya es una URL válida — devolver sin tocar para evitar recursión infinita
  if (
    p.startsWith('http://') ||
    p.startsWith('https://') ||
    p.startsWith('data:') ||
    p.startsWith('localimg://') ||
    p.startsWith('blob:') ||
    p.startsWith('file://') ||
    p.startsWith('./consolas/')      // imagen por defecto incluida en la app
  ) return p;

  // Ruta local de disco → localimg://local/?p=<base64>
  // Usamos base64 para evitar que Chromium interprete "C:" como hostname
  // y corrompa la URL antes de que llegue al handler
  const b64 = btoa(unescape(encodeURIComponent(p)));
  return `localimg://local/?p=${b64}`;
}

/**
 * parseImgs(raw) — parsea el campo imagenes de la BD (string JSON o array)
 */
export function parseImgs(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw) || []; }
  catch { return []; }
}

/**
 * firstImg(raw) — devuelve la primera imagen lista para usar en <img src>
 */
export function firstImg(raw, w = 800) {
  const imgs = parseImgs(raw);
  return imgs[0] ? (w ? thumb(imgs[0], w) : imgSrc(imgs[0])) : null;
}

/**
 * thumb(url, ancho) — versión reducida de una imagen de RAWG (sus originales pesan 1–2 MB;
 * a 640 px rondan 50 KB y a 200 px unos 7 KB). Otras URL se devuelven tal cual.
 */
export function thumb(p, w = 640) {
  const s = imgSrc(p);
  if (s && s.startsWith('https://images.igdb.com/igdb/image/upload/')) {      // IGDB: carátulas (verticales) y capturas (apaisadas)
    const t = /\/t_cover_/.test(s) ? (w <= 264 ? 't_cover_big' : w <= 640 ? 't_cover_big_2x' : 't_1080p') : (w <= 420 ? 't_screenshot_med' : w <= 890 ? 't_screenshot_big' : 't_1080p');
    return s.replace(/\/upload\/t_[a-z0-9_]+\//, `/upload/${t}/`);
  }
  if (!s || !s.startsWith('https://media.rawg.io/media/') || /\/media\/(resize|crop)\//.test(s)) return s;
  // RAWG solo sirve estos anchos (otros dan 404): se usa el primero que llegue al pedido
  const ancho = [200, 420, 640, 1280].find(x => x >= w) || 1280;
  return s.replace('https://media.rawg.io/media/', `https://media.rawg.io/media/resize/${ancho}/-/`);
}
