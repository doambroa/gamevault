/* eslint-disable */
// ─── Núcleo de datos de GameVault ─────────────────────────────────────────────
// Lo usan tanto Electron (electron/main.js) como la versión web/Android
// (src/platform/webApi.js). No depende de Node ni del navegador: recibe
//   SQL      → módulo sql.js ya inicializado
//   bytes    → Uint8Array con la BD existente (o null para crear una nueva)
//   persist  → (Uint8Array) => void   guarda la BD
//   http     → (url, {method, headers, body}) => Promise<{status, text}>
//   onChange → (evento) => void        avisa a la UI de cambios en segundo plano

const { createHltb } = require('./hltb');
const { createVentas } = require('./ventas');
const { englishTitlesFromWikipedia } = require('./titulos');

let RAWG_DEFAULT_KEY = '';   // viene de .env.local al compilar (scripts/gen-keys.js)
try { RAWG_DEFAULT_KEY = require('./keys').RAWG_KEY || ''; } catch {}
const { elegirMetacritic } = require('./metacritic');
const { buscarPrecio, tiendaDe } = require('./precios');

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS plataformas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
    marca TEXT, modelo TEXT, tipo TEXT, fechaAdquisicion TEXT,
    fechaLanzamientoEuropa TEXT, fechaLanzamientoAmerica TEXT, fechaLanzamientoAsia TEXT,
    precio REAL, precioSalida REAL, precioAmerica REAL, precioAsia REAL,
    unidadesVendidas TEXT, comentarios TEXT, imagenes TEXT DEFAULT '[]',
    unidades INTEGER DEFAULT 1,
    createdAt TEXT DEFAULT (datetime('now')), updatedAt TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS juegos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, plataformaId INTEGER NOT NULL,
    nombre TEXT NOT NULL, precio REAL, genero TEXT, numeroDeJugadores INTEGER,
    modoDeJuego TEXT, desarrolladora TEXT, fechaAdquisicion TEXT, fechaLanzamiento TEXT,
    region TEXT, idiomas TEXT, estado TEXT, comentarios TEXT, imagenes TEXT DEFAULT '[]',
    valoracion INTEGER, prestadoA TEXT, fechaPrestamo TEXT, prestadoUsuario TEXT,
    unidades INTEGER DEFAULT 1, tituloOriginal TEXT, tituloIngles TEXT, hltbName TEXT,
    hltbMain REAL, hltbExtra REAL, hltbComplete REAL, hltbFetched TEXT,
    ventasTotal REAL, ventasJson TEXT, ventasFetched TEXT,
    createdAt TEXT DEFAULT (datetime('now')), updatedAt TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (plataformaId) REFERENCES plataformas(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS deseos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
    plataforma TEXT, genero TEXT, desarrolladora TEXT, fechaLanzamiento TEXT,
    precioEstimado REAL, prioridad INTEGER DEFAULT 2, url TEXT, notas TEXT,
    imagenes TEXT DEFAULT '[]', rawgId TEXT,
    createdAt TEXT DEFAULT (datetime('now')), updatedAt TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS accesorios (
    id INTEGER PRIMARY KEY AUTOINCREMENT, plataformaId INTEGER NOT NULL,
    nombre TEXT NOT NULL, tipo TEXT, unidades INTEGER DEFAULT 1, precio REAL,
    estado TEXT, fechaAdquisicion TEXT, comentarios TEXT, imagenes TEXT DEFAULT '[]',
    createdAt TEXT DEFAULT (datetime('now')), updatedAt TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (plataformaId) REFERENCES plataformas(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT);
`;

// Columnas añadidas en versiones posteriores (migración automática)
const MIGRATIONS = {
  plataformas: [['unidades', 'INTEGER DEFAULT 1']],
  juegos: [
    ['valoracion', 'INTEGER'], ['prestadoA', 'TEXT'], ['fechaPrestamo', 'TEXT'],
    ['unidades', 'INTEGER DEFAULT 1'],
    ['hltbMain', 'REAL'], ['hltbExtra', 'REAL'], ['hltbComplete', 'REAL'], ['hltbFetched', 'TEXT'],
    ['ventasTotal', 'REAL'], ['ventasJson', 'TEXT'], ['ventasFetched', 'TEXT'],
    ['tituloOriginal', 'TEXT'], ['tituloIngles', 'TEXT'], ['hltbName', 'TEXT'],
    ['prestadoUsuario', 'TEXT'],
    ['historialPrestamos', 'TEXT'],   // JSON: [{ a, au, desde, hasta }] — préstamos ya devueltos
    ['sinFinal', 'INTEGER'],          // 1 = no se «termina» (Mario Kart, Smash…): no cuenta para la pila
    ['metacritic', 'INTEGER'],        // nota de Metacritic (0–100), vía RAWG
    ['metacriticFetched', 'TEXT'],    // cuándo se buscó (aunque no se encontrara): no se vuelve a buscar
    ['metacriticNombre', 'TEXT'],     // a qué juego de RAWG corresponde la nota
    ['precioSalida', 'REAL'],         // precio de lanzamiento (€). «precio» sigue siendo lo que se pagó
    ['precioSalidaFuente', 'TEXT'],   // 'Nintendo' | 'Steam' = encontrado solo; vacío = puesto a mano
    ['precioSalidaFetched', 'TEXT'],  // cuándo se buscó (aunque no se encontrara): no se vuelve a buscar
  ],
  deseos: [['precioSalida', 'REAL'], ['precioSalidaFuente', 'TEXT'], ['precioSalidaFetched', 'TEXT']],      // como en juegos
  accesorios: [],
};

const PLAT_FIELDS = ['nombre', 'marca', 'modelo', 'tipo', 'fechaAdquisicion', 'fechaLanzamientoEuropa',
  'fechaLanzamientoAmerica', 'fechaLanzamientoAsia', 'precio', 'precioSalida', 'precioAmerica', 'precioAsia',
  'unidadesVendidas', 'comentarios', 'imagenes', 'unidades'];
const JUEGO_FIELDS = ['plataformaId', 'nombre', 'precio', 'genero', 'numeroDeJugadores', 'modoDeJuego',
  'desarrolladora', 'fechaAdquisicion', 'fechaLanzamiento', 'region', 'idiomas', 'estado', 'comentarios',
  'imagenes', 'valoracion', 'prestadoA', 'fechaPrestamo', 'unidades', 'tituloOriginal', 'prestadoUsuario', 'metacritic', 'precioSalida'];
const ACC_FIELDS = ['plataformaId', 'nombre', 'tipo', 'unidades', 'precio', 'estado', 'fechaAdquisicion',
  'comentarios', 'imagenes'];
const DESEO_FIELDS = ['nombre', 'plataforma', 'genero', 'desarrolladora', 'fechaLanzamiento', 'precioEstimado',
  'prioridad', 'url', 'notas', 'imagenes', 'rawgId', 'precioSalida'];
const NUMERIC = new Set(['precio', 'precioSalida', 'precioAmerica', 'precioAsia', 'numeroDeJugadores',
  'valoracion', 'plataformaId', 'precioEstimado', 'prioridad', 'unidades', 'metacritic', 'precioSalida']);

// Normaliza un valor de formulario para la BD
function clean(field, v) {
  if (field === 'imagenes') {
    if (Array.isArray(v)) return JSON.stringify(v);
    if (typeof v === 'string') { try { const a = JSON.parse(v); return JSON.stringify(Array.isArray(a) ? a : []); } catch { return '[]'; } }
    return '[]';
  }
  if (field === 'unidades') {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 1 ? n : 1;
  }
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') v = v.trim();
  if (v === '') return null;
  if (NUMERIC.has(field)) {
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return v;
}

function createCore({ SQL, bytes, persist = () => {}, http = null, onChange = () => {}, onDirty = () => {}, log = () => {} }) {
  const db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  const isNew = !bytes;

  // ── helpers SQL ──────────────────────────────────────────────────────────
  let batchDepth = 0;
  const save = () => { if (batchDepth === 0) { try { persist(db.export()); } catch (e) { log('Error guardando BD:', e.message); } } };
  function all(sql, p = []) {
    const s = db.prepare(sql); s.bind(p);
    const rows = []; while (s.step()) rows.push(s.getAsObject()); s.free(); return rows;
  }
  const one = (sql, p = []) => all(sql, p)[0] || null;
  function run(sql, p = []) {
    db.run(sql, p);
    const id = db.exec('SELECT last_insert_rowid() id')[0]?.values[0][0];
    save();
    return id;
  }
  function batch(fn) {
    batchDepth++;
    db.run('BEGIN');
    try { const r = fn(); db.run('COMMIT'); return r; }
    catch (e) { try { db.run('ROLLBACK'); } catch {} throw e; }
    finally { batchDepth--; save(); }
  }
  const cols = t => all(`PRAGMA table_info(${t})`).map(r => r.name);

  // ── Esquema y migraciones ────────────────────────────────────────────────
  db.run(SCHEMA);
  for (const [table, list] of Object.entries(MIGRATIONS)) {
    const have = cols(table);
    for (const [c, type] of list) if (!have.includes(c)) db.run(`ALTER TABLE ${table} ADD COLUMN ${c} ${type}`);
  }
  // Filas antiguas sin unidades → 1
  db.run('UPDATE juegos SET unidades=1 WHERE unidades IS NULL OR unidades<1');
  db.run('UPDATE plataformas SET unidades=1 WHERE unidades IS NULL OR unidades<1');
  // Limpiar juegos huérfanos (antes no se activaban las claves foráneas)
  db.run('DELETE FROM juegos WHERE plataformaId NOT IN (SELECT id FROM plataformas)');
  db.run('PRAGMA foreign_keys = ON');
  save();

  // Historial de préstamos: al devolver (o cambiar de persona) se guarda quién lo tuvo y cuánto
  function alHistorial(id, p) {
    const row = one('SELECT historialPrestamos h FROM juegos WHERE id=?', [id]);
    let h = []; try { h = JSON.parse(row?.h || '[]') || []; } catch {}
    h.push({ a: p.prestadoA, au: p.prestadoUsuario || null, desde: p.fechaPrestamo || null, hasta: new Date().toISOString().slice(0, 10) });
    run('UPDATE juegos SET historialPrestamos=? WHERE id=?', [JSON.stringify(h.slice(-50)), id]);
  }

  // ── Importar / exportar colección ────────────────────────────────────────
  function importColeccion(data, { replace = false, todo = false } = {}) {
    if (!data || typeof data !== 'object') throw new Error('Fichero no válido');
    const plats = Array.isArray(data.plataformas) ? data.plataformas : [];
    const juegos = Array.isArray(data.juegos) ? data.juegos : [];
    const deseos = Array.isArray(data.deseos) ? data.deseos : [];
    const accesorios = Array.isArray(data.accesorios) ? data.accesorios : [];
    if (!todo && !plats.length && !juegos.length && !deseos.length) throw new Error('El fichero no contiene plataformas, juegos ni deseos');
    // Sin claves foráneas durante la importación: INSERT OR REPLACE en una plataforma
    // borraría en cascada sus juegos, y un juego huérfano abortaría todo el fichero.
    db.run('PRAGMA foreign_keys = OFF');
    try { return importBody(plats, juegos, deseos, accesorios, replace, todo); }
    finally {
      db.run('DELETE FROM juegos WHERE plataformaId NOT IN (SELECT id FROM plataformas)');
      db.run('DELETE FROM accesorios WHERE plataformaId NOT IN (SELECT id FROM plataformas)');
      db.run('PRAGMA foreign_keys = ON');
      save();
    }
  }
  function importBody(plats, juegos, deseos, accesorios, replace, todo) {
    return batch(() => {
      if (replace) {
        db.run('DELETE FROM juegos'); db.run('DELETE FROM accesorios'); db.run('DELETE FROM plataformas');
        if (deseos.length || todo) db.run('DELETE FROM deseos');
      }
      const ins = (table, row) => {
        const valid = cols(table);
        const keys = Object.keys(row).filter(k => valid.includes(k));
        if (!keys.length) return;
        const vals = keys.map(k => {
          let v = row[k];
          if (k === 'imagenes') return clean('imagenes', v);
          if (k === 'unidades') return clean('unidades', v);
          if (v !== null && typeof v === 'object') v = JSON.stringify(v);
          return v === undefined ? null : v;
        });
        db.run(`INSERT OR REPLACE INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, vals);
      };
      plats.forEach(p => ins('plataformas', p));
      juegos.forEach(j => ins('juegos', j));
      deseos.forEach(d => ins('deseos', d));
      accesorios.forEach(a => ins('accesorios', a));
      db.run("DELETE FROM config WHERE key='imgsPorDefecto'");   // la interfaz pondrá las imágenes por defecto que falten
      db.run('UPDATE juegos SET unidades=1 WHERE unidades IS NULL OR unidades<1');
      db.run('UPDATE accesorios SET unidades=1 WHERE unidades IS NULL OR unidades<1');
      db.run('UPDATE plataformas SET unidades=1 WHERE unidades IS NULL OR unidades<1');
      return { plataformas: plats.length, juegos: juegos.length, deseos: deseos.length, accesorios: accesorios.length };
    });
  }
  const exportData = () => ({
    version: '2.0', app: 'GameVault', exportedAt: new Date().toISOString(),
    plataformas: all('SELECT * FROM plataformas'),
    juegos: all('SELECT * FROM juegos'),
    deseos: all('SELECT * FROM deseos'),
    accesorios: all('SELECT * FROM accesorios'),
  });

  // ── Servicios externos (HLTB / ventas / RAWG) ────────────────────────────
  const hltb = http ? createHltb(http, log) : null;
  const ventas = http ? createVentas(http, log) : null;

  const rawgKey = () => (one("SELECT value FROM config WHERE key='rawg_api_key'") || {}).value || RAWG_DEFAULT_KEY;
  // Nota de Metacritic (RAWG la trae en la búsqueda). null = no encontrado con seguridad
  async function fetchMetacriticFor(juego) {
    if (!http) throw new Error('Sin conexión a internet en esta plataforma');
    const key = rawgKey(); if (!key) throw new Error('Sin clave de RAWG');
    const buscar = async q => {
      const r = await http(`https://api.rawg.io/api/games?key=${encodeURIComponent(key)}&search=${encodeURIComponent(q)}&page_size=8`, { method: 'GET', headers: { Accept: 'application/json' } });
      if (r.status !== 200) throw new Error('RAWG ' + r.status);
      return JSON.parse(r.text).results || [];
    };
    let res = elegirMetacritic(await buscar(searchName(juego)), juego);
    if (!res && juego.tituloOriginal && juego.tituloOriginal !== juego.nombre) res = elegirMetacritic(await buscar(juego.nombre), juego);
    return res;
  }
  function saveMetacritic(id, r) {
    run(`UPDATE juegos SET metacritic=?,metacriticNombre=?,metacriticFetched=datetime('now') WHERE id=?`, [r && r.score != null ? r.score : null, r ? r.nombre : null, id]);
  }

  // Precio de salida (tienda de Nintendo / Steam). Con plataforma en el objeto, o la de su consola
  const platDe = j => j.plataforma || (one('SELECT nombre FROM plataformas WHERE id=?', [Number(j.plataformaId)]) || {}).nombre || '';
  async function fetchPrecioFor(juego) {
    if (!http) throw new Error('Sin conexión a internet en esta plataforma');
    return buscarPrecio(http, { ...juego, plataforma: platDe(juego) });
  }
  function savePrecio(id, p) {
    run(`UPDATE juegos SET precioSalida=?,precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [p ? p.precio : null, p ? p.fuente : null, id]);
  }
  // Busca y guarda el de un juego que no lo tenga (y sigue sin tenerlo al volver la respuesta: pudo ponerse a mano mientras)
  async function autoPrecio(id) {
    const j = one('SELECT * FROM juegos WHERE id=?', [id]);
    if (!j || j.precioSalidaFetched != null || j.precioSalida != null) return;
    if (!tiendaDe(platDe(j))) return;
    const p = await fetchPrecioFor(j);
    const k = one('SELECT nombre,plataformaId,precioSalida,precioSalidaFetched FROM juegos WHERE id=?', [id]);
    if (!k || k.precioSalida != null || k.precioSalidaFetched != null || k.nombre !== j.nombre || k.plataformaId !== j.plataformaId) return;
    savePrecio(id, p); onChange({ type: 'juego', id }); dirty();
  }

  async function rawgNames(nombre) {
    if (!http) return [];
    try {
      const key = rawgKey();
      const r = await http(`https://api.rawg.io/api/games?key=${encodeURIComponent(key)}&search=${encodeURIComponent(nombre)}&page_size=3`, { method: 'GET', headers: { Accept: 'application/json' } });
      if (r.status !== 200) return [];
      const j = JSON.parse(r.text);
      return (j.results || []).map(g => g.name).filter(Boolean);
    } catch { return []; }
  }

  /**
   * Nombres alternativos (normalmente el título en inglés) para un juego cuyo título
   * está en otro idioma: Wikipedia en español → artículo inglés, y RAWG.
   * Se guardan en juegos.tituloIngles para no repetir la consulta.
   */
  async function altNamesFor(juego) {
    if (juego.tituloIngles != null) { try { return JSON.parse(juego.tituloIngles) || []; } catch { return []; } }
    let names = [];
    try { names = await englishTitlesFromWikipedia(http, juego.nombre); } catch (e) { log('[Títulos] Wikipedia:', e.message); }
    try { names = names.concat(await rawgNames(juego.nombre)); } catch {}
    names = [...new Set(names.filter(n => n && n.toLowerCase() !== String(juego.nombre).toLowerCase()))].slice(0, 4);
    log(`[Títulos] "${juego.nombre}" → ${names.length ? names.join(' | ') : '(sin alternativas)'}`);
    if (juego.id) { juego.tituloIngles = JSON.stringify(names); run('UPDATE juegos SET tituloIngles=? WHERE id=?', [juego.tituloIngles, juego.id]); }
    return names;
  }
  // El título "de búsqueda": el que haya escrito el usuario en Título original, si no el nombre
  const searchName = j => String(j.tituloOriginal || '').trim() || j.nombre;

  async function fetchHltbFor(juego) {
    if (!hltb) throw new Error('Sin conexión a internet en esta plataforma');
    const year = (juego.fechaLanzamiento || '').slice(0, 4) || null;
    const main = searchName(juego);
    let res = await hltb.lookup(main, { year, altNames: main !== juego.nombre ? [juego.nombre] : [] });
    if (!res) {
      const alt = await altNamesFor(juego);   // título traducido/canónico en inglés
      if (alt.length) res = await hltb.lookup(alt[0], { year, altNames: [...alt.slice(1), main] });
    }
    return res;
  }

  async function fetchVentasFor(juego) {
    if (!ventas) throw new Error('Sin conexión a internet en esta plataforma');
    const main = searchName(juego);
    // El nombre canónico que devolvió HLTB suele ser el de VGChartz (p.ej. "Personal Trainer: Cooking")
    const extra = [juego.hltbName].filter(n => n && n !== main);
    let res = await ventas.lookup(main, { altNames: [...extra, ...(main !== juego.nombre ? [juego.nombre] : [])] });
    if (!res) {
      const alt = await altNamesFor(juego);
      if (alt.length || extra.length) res = await ventas.lookup(alt[0] || extra[0], { altNames: [...alt.slice(1), ...extra, main] });
    }
    return res;
  }

  const netMsg = (site, e) => (/fetch|ENOTFOUND|ECONN|ERR_|network|tiempo agotado|timeout/i.test(e.message || '')
    ? `No se pudo conectar con ${site}. Comprueba la conexión a internet.`
    : e.message);

  function saveHltb(id, r) {
    run(`UPDATE juegos SET hltbMain=?,hltbExtra=?,hltbComplete=?,hltbName=?,hltbFetched=datetime('now') WHERE id=?`,
      [r ? r.hltbMain : null, r ? r.hltbExtra : null, r ? r.hltbComplete : null, r ? r.hltbName : null, id]);
  }
  function saveVentas(id, r) {
    run(`UPDATE juegos SET ventasTotal=?,ventasJson=?,ventasFetched=datetime('now') WHERE id=?`,
      [r ? r.total : null, r ? JSON.stringify(r) : null, id]);
  }

  const dirty = () => { try { onDirty(); } catch {} };

  // Cola en segundo plano: una petición cada ~1,2 s para no saturar HLTB/VGChartz
  const queue = [];
  let working = false;
  function enqueue(task) {
    queue.push(task);
    if (!working) pump();
  }
  async function pump() {
    working = true;
    while (queue.length) {
      const t = queue.shift();
      try { await t(); } catch (e) { log('[cola] tarea falló:', e.message); }
      await new Promise(r => setTimeout(r, 1200));
    }
    working = false;
  }
  function scheduleEnrich(id, { hltb: doH = true, ventas: doV = true, meta: doM = true, precio: doP = true } = {}) {
    if (!http) return;
    enqueue(async () => {
      const j = one('SELECT * FROM juegos WHERE id=?', [id]);
      if (!j) return;
      if (doP) { try { await autoPrecio(id); } catch (e) { log('[Precio] auto:', e.message); } }
      if (doM && j.metacriticFetched == null) { try { saveMetacritic(id, await fetchMetacriticFor(j)); onChange({ type: 'juego', id }); dirty(); } catch (e) { log('[Metacritic] auto:', e.message); } }
      if (doH) { try { saveHltb(id, await fetchHltbFor(j)); onChange({ type: 'juego', id }); dirty(); } catch (e) { log('[HLTB] auto:', e.message); } }
      if (doV) { try { saveVentas(id, await fetchVentasFor(j)); onChange({ type: 'juego', id }); dirty(); } catch (e) { log('[Ventas] auto:', e.message); } }
    });
  }

  // Juegos que nunca se buscaron en Metacritic (los dados de alta con una versión anterior): poco a poco, en segundo plano
  let rellenando = false;
  function rellenarMetacritic() {
    if (!http || rellenando || !rawgKey()) return 0;
    const ids = all('SELECT id FROM juegos WHERE metacriticFetched IS NULL ORDER BY id').map(r => r.id);
    if (!ids.length) return 0;
    rellenando = true;
    log(`[Metacritic] buscando la nota de ${ids.length} juegos`);
    ids.forEach((id, k) => enqueue(async () => {
      try {
        const j = one('SELECT * FROM juegos WHERE id=?', [id]);
        if (j && j.metacriticFetched == null) { saveMetacritic(id, await fetchMetacriticFor(j)); onChange({ type: 'juego', id }); dirty(); }
      } catch (e) { log('[Metacritic] relleno:', e.message); }
      finally { if (k === ids.length - 1) rellenando = false; }
    }));
    return ids.length;
  }

  // Lo mismo con el precio de salida de los juegos dados de alta con una versión anterior (solo consolas con tienda donde mirarlo)
  let rellenandoPrecios = false;
  function rellenarPrecios() {
    if (!http || rellenandoPrecios) return 0;
    const ids = all('SELECT j.id,p.nombre plat FROM juegos j JOIN plataformas p ON p.id=j.plataformaId WHERE j.precioSalidaFetched IS NULL AND j.precioSalida IS NULL ORDER BY j.id')
      .filter(r => tiendaDe(r.plat)).map(r => r.id);
    if (!ids.length) return 0;
    rellenandoPrecios = true;
    log(`[Precio] buscando el precio de salida de ${ids.length} juegos`);
    ids.forEach((id, k) => enqueue(async () => {
      try { await autoPrecio(id); } catch (e) { log('[Precio] relleno:', e.message); }
      finally { if (k === ids.length - 1) rellenandoPrecios = false; }
    }));
    return ids.length;
  }

  // ── Operaciones ──────────────────────────────────────────────────────────
  const insertRow = (table, fields, d) => run(
    `INSERT INTO ${table} (${fields.join(',')}) VALUES (${fields.map(() => '?').join(',')})`,
    fields.map(f => clean(f, d[f])));
  const updateRow = (table, fields, d) => run(
    `UPDATE ${table} SET ${fields.map(f => f + '=?').join(',')},updatedAt=datetime('now') WHERE id=?`,
    [...fields.map(f => clean(f, d[f])), d.id]);

  const handlers = {
    // Plataformas
    'p:all': () => all(`SELECT p.*,
        (SELECT COUNT(*) FROM juegos j WHERE j.plataformaId=p.id) numJuegos,
        (SELECT COALESCE(SUM(COALESCE(j.unidades,1)),0) FROM juegos j WHERE j.plataformaId=p.id) unidadesJuegos,
        (SELECT COUNT(*) FROM accesorios a WHERE a.plataformaId=p.id) numAccesorios
      FROM plataformas p ORDER BY p.nombre COLLATE NOCASE`),
    'p:one': id => one('SELECT * FROM plataformas WHERE id=?', [Number(id)]),
    'p:create': d => {
      if (!d || !String(d.nombre || '').trim()) throw new Error('El nombre es obligatorio');
      const id = insertRow('plataformas', PLAT_FIELDS, d);
      return one('SELECT * FROM plataformas WHERE id=?', [id]);
    },
    'p:update': d => {
      if (!d || !d.id) throw new Error('Falta el id');
      updateRow('plataformas', PLAT_FIELDS, d);
      return one('SELECT * FROM plataformas WHERE id=?', [d.id]);
    },
    'p:delete': id => {
      batch(() => {
        db.run('DELETE FROM juegos WHERE plataformaId=?', [Number(id)]);
        db.run('DELETE FROM accesorios WHERE plataformaId=?', [Number(id)]);
        db.run('DELETE FROM plataformas WHERE id=?', [Number(id)]);
      });
      return { ok: true };
    },

    // Juegos
    'j:all': (f = {}) => {
      f = f || {};
      let q = `SELECT j.*,p.nombre plataformaNombre,p.marca plataformaMarca
        FROM juegos j LEFT JOIN plataformas p ON j.plataformaId=p.id WHERE 1=1`;
      const p = [];
      if (f.plataformaId) { q += ' AND j.plataformaId=?'; p.push(Number(f.plataformaId)); }
      if (f.genero) { q += ' AND j.genero=?'; p.push(f.genero); }
      if (f.estado) { q += ' AND j.estado=?'; p.push(f.estado); }
      if (f.region) { q += ' AND j.region=?'; p.push(f.region); }
      if (f.anio) { q += " AND substr(j.fechaLanzamiento,1,4)=?"; p.push(String(f.anio)); }
      if (f.busqueda) { q += ' AND j.nombre LIKE ?'; p.push('%' + f.busqueda + '%'); }
      if (f.desarrolladora) { q += ' AND j.desarrolladora=?'; p.push(f.desarrolladora); }
      if (f.prestado) { q += " AND j.prestadoA IS NOT NULL AND j.prestadoA!=''"; }
      return all(q + ' ORDER BY p.nombre COLLATE NOCASE, j.nombre COLLATE NOCASE', p);
    },
    'j:byPlat': id => all('SELECT * FROM juegos WHERE plataformaId=? ORDER BY nombre COLLATE NOCASE', [Number(id)]),
    'j:one': id => one('SELECT * FROM juegos WHERE id=?', [Number(id)]),
    'j:create': d => {
      if (!d || !String(d.nombre || '').trim()) throw new Error('El nombre es obligatorio');
      if (!d.plataformaId || !one('SELECT id FROM plataformas WHERE id=?', [Number(d.plataformaId)])) throw new Error('Plataforma no válida');
      const id = insertRow('juegos', JUEGO_FIELDS, d);
      if (d.metacritic != null && d.metacritic !== '') run(`UPDATE juegos SET metacriticFetched=datetime('now'),metacriticNombre=? WHERE id=?`, [d.metacriticNombre || null, id]);   // ya vino de RAWG al elegirlo
      if (clean('precioSalida', d.precioSalida) != null) run(`UPDATE juegos SET precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [d.precioSalidaFuente || null, id]);
      if (d.autoEnrich !== false) scheduleEnrich(id);
      return one('SELECT * FROM juegos WHERE id=?', [id]);
    },
    'j:update': d => {
      if (!d || !d.id) throw new Error('Falta el id');
      const before = one('SELECT * FROM juegos WHERE id=?', [d.id]);
      if (!before) throw new Error('El juego no existe');
      d = { ...before, ...d };                                   // lo que no llega del formulario se conserva
      updateRow('juegos', JUEGO_FIELDS, d);
      if (clean('metacritic', d.metacritic) !== (before.metacritic ?? null)) run(`UPDATE juegos SET metacriticFetched=datetime('now'),metacriticNombre=NULL WHERE id=?`, [d.id]);   // puesta a mano: no se vuelve a buscar
      // Precio de salida: puesto a mano (o elegido en el formulario) manda; si era de la tienda y el juego o la consola cambian, se busca otra vez
      const mismoPrecio = clean('precioSalida', d.precioSalida) === (before.precioSalida ?? null);
      if (!mismoPrecio) run(`UPDATE juegos SET precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [clean('precioSalida', d.precioSalida) == null ? null : d.precioSalidaFuente || null, d.id]);
      else if ((before.precioSalidaFuente || before.precioSalida == null) && (clean('nombre', d.nombre) !== before.nombre || Number(d.plataformaId) !== before.plataformaId)) {
        run('UPDATE juegos SET precioSalida=NULL,precioSalidaFuente=NULL,precioSalidaFetched=NULL WHERE id=?', [d.id]);
        scheduleEnrich(d.id, { hltb: false, ventas: false, meta: false });
      }
      // Si cambia el nombre o el título original, los datos de duración/ventas ya no valen
      if (before && (clean('nombre', d.nombre) !== before.nombre || clean('tituloOriginal', d.tituloOriginal) !== (before.tituloOriginal ?? null))) {
        run('UPDATE juegos SET hltbMain=NULL,hltbExtra=NULL,hltbComplete=NULL,hltbName=NULL,hltbFetched=NULL,ventasTotal=NULL,ventasJson=NULL,ventasFetched=NULL,tituloIngles=NULL WHERE id=?', [d.id]);
        // la nota de Metacritic también es de otro juego, salvo que se haya puesto a mano en el formulario
        if ((d.metacritic ?? null) === (before.metacritic ?? null)) run('UPDATE juegos SET metacritic=NULL,metacriticNombre=NULL,metacriticFetched=NULL WHERE id=?', [d.id]);
        scheduleEnrich(d.id);
      }
      return one('SELECT * FROM juegos WHERE id=?', [d.id]);
    },
    'j:delete': id => { run('DELETE FROM juegos WHERE id=?', [Number(id)]); return { ok: true }; },
    'j:needsCovers': () => all("SELECT id, nombre, plataformaId FROM juegos WHERE imagenes='[]' OR imagenes IS NULL OR imagenes=''"),
    'j:updateCovers': ({ id, imagenes }) => { run(`UPDATE juegos SET imagenes=?, updatedAt=datetime('now') WHERE id=?`, [clean('imagenes', imagenes), id]); return { ok: true }; },
    'j:prestados': () => all(`SELECT j.*,p.nombre plataformaNombre FROM juegos j LEFT JOIN plataformas p ON j.plataformaId=p.id
      WHERE j.prestadoA IS NOT NULL AND j.prestadoA != '' ORDER BY j.fechaPrestamo DESC`),
    'j:prestar': ({ id, prestadoA, fechaPrestamo, prestadoUsuario }) => {
      // si ya estaba prestado a otra persona, ese préstamo pasa al historial
      const antes = one('SELECT prestadoA,prestadoUsuario,fechaPrestamo FROM juegos WHERE id=?', [id]);
      if (antes && antes.prestadoA && (antes.prestadoA !== clean('prestadoA', prestadoA) || (antes.prestadoUsuario || null) !== (clean('prestadoUsuario', prestadoUsuario) || null))) alHistorial(id, antes);
      run(`UPDATE juegos SET prestadoA=?,fechaPrestamo=?,prestadoUsuario=?,updatedAt=datetime('now') WHERE id=?`,
        [clean('prestadoA', prestadoA), clean('fechaPrestamo', fechaPrestamo), clean('prestadoUsuario', prestadoUsuario), id]);
      return one('SELECT * FROM juegos WHERE id=?', [id]);
    },
    'j:devolver': id => {
      const antes = one('SELECT prestadoA,prestadoUsuario,fechaPrestamo FROM juegos WHERE id=?', [id]);
      if (antes && antes.prestadoA) alHistorial(id, antes);
      run(`UPDATE juegos SET prestadoA=NULL,fechaPrestamo=NULL,prestadoUsuario=NULL,updatedAt=datetime('now') WHERE id=?`, [id]);
      return one('SELECT * FROM juegos WHERE id=?', [id]);
    },
    'j:sinFinal': ({ id, valor }) => {
      run(`UPDATE juegos SET sinFinal=?,updatedAt=datetime('now') WHERE id=?`, [valor ? 1 : null, id]);
      return one('SELECT * FROM juegos WHERE id=?', [id]);
    },
    // keepOnMiss: si no se encuentra, conservar los tiempos que hubiera (importación masiva)
    'j:hltbFetch': async ({ id, nombre, keepOnMiss = false } = {}) => {
      const j = one('SELECT * FROM juegos WHERE id=?', [Number(id)]) || { id, nombre };
      if (nombre) j.nombre = nombre;
      const before = [j.hltbMain, j.hltbExtra, j.hltbComplete].map(v => v ?? null);
      try {
        const r = await fetchHltbFor(j);
        if (!r) {
          if (j.id && !keepOnMiss) saveHltb(j.id, null);
          return { ok: false, notFound: true, error: `"${j.nombre}" no aparece en HowLongToBeat` };
        }
        if (j.id) saveHltb(j.id, r);
        const changed = [r.hltbMain, r.hltbExtra, r.hltbComplete].some((v, i) => (v ?? null) !== before[i]);
        return { ok: true, changed, ...r };
      } catch (e) { return { ok: false, error: netMsg('HowLongToBeat', e) }; }
    },
    'j:metacriticFetch': async ({ id } = {}) => {
      const j = one('SELECT * FROM juegos WHERE id=?', [Number(id)]);
      if (!j) return { ok: false, error: 'El juego no existe' };
      try {
        const r = await fetchMetacriticFor(j);
        saveMetacritic(j.id, r);
        dirty();
        if (!r || r.score == null) return { ok: false, notFound: true, error: r ? `RAWG no tiene nota de Metacritic para «${r.nombre}»` : `«${j.nombre}» no aparece en RAWG con seguridad` };
        return { ok: true, metacritic: r.score, nombre: r.nombre };
      } catch (e) { return { ok: false, error: netMsg('RAWG', e) }; }
    },
    // Precio de salida de un juego del formulario (aún sin guardar): { nombre, plataforma | plataformaId, fechaLanzamiento }
    'j:precioBuscar': async (d = {}) => {
      if (!tiendaDe(platDe(d))) return { ok: false, sinTienda: true };
      try { const p = await fetchPrecioFor(d); return p ? { ok: true, ...p } : { ok: false, notFound: true }; }
      catch (e) { return { ok: false, error: netMsg('la tienda', e) }; }
    },
    'j:precioRellenar': () => ({ ok: true, pendientes: rellenarPrecios() }),
    'j:metacriticRellenar': () => ({ ok: true, pendientes: rellenarMetacritic() }),
    'j:ventasFetch': async ({ id, nombre } = {}) => {
      const j = one('SELECT * FROM juegos WHERE id=?', [Number(id)]) || { id, nombre };
      if (nombre) j.nombre = nombre;
      try {
        const r = await fetchVentasFor(j);
        if (j.id) saveVentas(j.id, r);
        if (!r) return { ok: false, notFound: true, error: `"${j.nombre}" no aparece en VGChartz` };
        return { ok: true, ...r };
      } catch (e) { return { ok: false, error: netMsg('VGChartz', e) }; }
    },

    // Deseos
    // Accesorios (mandos, periféricos, memorias…) de cada consola
    'a:all': () => all(`SELECT a.*,p.nombre plataformaNombre FROM accesorios a
      LEFT JOIN plataformas p ON a.plataformaId=p.id ORDER BY p.nombre COLLATE NOCASE, a.nombre COLLATE NOCASE`),
    'a:byPlat': id => all('SELECT * FROM accesorios WHERE plataformaId=? ORDER BY nombre COLLATE NOCASE', [Number(id)]),
    'a:create': d => {
      if (!d || !String(d.nombre || '').trim()) throw new Error('El accesorio necesita un nombre');
      if (!d.plataformaId) throw new Error('El accesorio necesita una consola');
      const id = insertRow('accesorios', ACC_FIELDS, { unidades: 1, ...d });
      return one('SELECT * FROM accesorios WHERE id=?', [id]);
    },
    'a:update': d => {
      if (!d || !d.id) throw new Error('Falta el id');
      const cur = one('SELECT * FROM accesorios WHERE id=?', [Number(d.id)]);
      if (!cur) throw new Error('El accesorio no existe');
      updateRow('accesorios', ACC_FIELDS, { ...cur, ...d });          // lo que no llega se conserva
      return one('SELECT * FROM accesorios WHERE id=?', [d.id]);
    },
    'a:delete': id => { run('DELETE FROM accesorios WHERE id=?', [Number(id)]); return { ok: true }; },

    'd:all': () => all('SELECT * FROM deseos ORDER BY prioridad, nombre COLLATE NOCASE'),
    'd:create': d => {
      if (!d || !String(d.nombre || '').trim()) throw new Error('El nombre es obligatorio');
      const id = insertRow('deseos', DESEO_FIELDS, { prioridad: 2, ...d });
      if (clean('precioSalida', d.precioSalida) != null) run(`UPDATE deseos SET precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [d.precioSalidaFuente || null, id]);
      return one('SELECT * FROM deseos WHERE id=?', [id]);
    },
    'd:update': d => {
      const a = one('SELECT * FROM deseos WHERE id=?', [Number(d.id)]); if (!a) return { error: 'not found' };
      d = { ...a, ...d }; updateRow('deseos', DESEO_FIELDS, d);
      const v = clean('precioSalida', d.precioSalida);
      if (v !== (a.precioSalida ?? null)) run(`UPDATE deseos SET precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [v == null ? null : d.precioSalidaFuente || null, a.id]);
      else if ((a.precioSalidaFuente || v == null) && (clean('nombre', d.nombre) !== a.nombre || clean('plataforma', d.plataforma) !== a.plataforma))
        run('UPDATE deseos SET precioSalida=NULL,precioSalidaFuente=NULL,precioSalidaFetched=NULL WHERE id=?', [a.id]);
      return one('SELECT * FROM deseos WHERE id=?', [d.id]);
    },
    // Busca el precio oficial de un deseo que aún no se haya mirado; devuelve el deseo como queda
    'd:precio': async id => {
      const lee = () => one('SELECT * FROM deseos WHERE id=?', [Number(id)]);
      const d = lee(); if (!d || !http || d.precioSalida != null || d.precioSalidaFetched != null || !tiendaDe(d.plataforma)) return d;
      let p; try { p = await buscarPrecio(http, d); } catch (e) { log('[Precio] deseo:', e.message); return d; }
      const k = lee(); if (!k || k.precioSalida != null || k.nombre !== d.nombre || k.plataforma !== d.plataforma) return k;
      run(`UPDATE deseos SET precioSalida=?,precioSalidaFuente=?,precioSalidaFetched=datetime('now') WHERE id=?`, [p ? p.precio : null, p ? p.fuente : null, k.id]); dirty();
      return lee();
    },
    'd:delete': id => { run('DELETE FROM deseos WHERE id=?', [Number(id)]); return { ok: true }; },
    'd:move': ({ id, plataformaId }) => {
      const d = one('SELECT * FROM deseos WHERE id=?', [Number(id)]);
      if (!d) return { error: 'not found' };
      if (!one('SELECT id FROM plataformas WHERE id=?', [Number(plataformaId)])) return { error: 'Plataforma no válida' };
      const jid = batch(() => {
        db.run(`INSERT INTO juegos (plataformaId,nombre,genero,desarrolladora,fechaLanzamiento,imagenes,precio,unidades,comentarios,precioSalida,precioSalidaFuente,precioSalidaFetched)
          VALUES (?,?,?,?,?,?,?,1,?,?,?,?)`, [Number(plataformaId), d.nombre, d.genero, d.desarrolladora, d.fechaLanzamiento,
          clean('imagenes', d.imagenes), d.precioEstimado, d.notas,
          d.precioSalida, d.precioSalidaFuente, d.precioSalida != null ? d.precioSalidaFetched || 'x' : null]);
        const newId = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
        db.run('DELETE FROM deseos WHERE id=?', [Number(id)]);
        return newId;
      });
      scheduleEnrich(jid);
      return { ok: true, juegoId: jid };
    },

    // Estadísticas
    'stats': () => ({
      totalPlataformas: one('SELECT COUNT(*) n FROM plataformas').n,
      totalJuegos: one('SELECT COUNT(*) n FROM juegos').n,
      totalDeseos: one('SELECT COUNT(*) n FROM deseos').n,
      totalPrestados: one("SELECT COUNT(*) n FROM juegos WHERE prestadoA IS NOT NULL AND prestadoA != ''").n,
      valorJuegos: one('SELECT COALESCE(SUM(precio),0) v FROM juegos').v,
      valorConsolas: one('SELECT COALESCE(SUM(precio),0) v FROM plataformas').v,
      valorColeccion: one('SELECT COALESCE(SUM(precio),0) v FROM juegos').v,
      porPlataforma: all(`SELECT p.id,p.nombre,p.marca,p.imagenes,p.precio precioConsola,
        COUNT(j.id) numJuegos,COALESCE(SUM(j.precio),0) valorJuegos,
        COALESCE(p.precio,0)+COALESCE(SUM(j.precio),0) valorTotal
        FROM plataformas p LEFT JOIN juegos j ON p.id=j.plataformaId GROUP BY p.id ORDER BY numJuegos DESC, p.nombre`),
      porGenero: all(`SELECT genero,COUNT(*) n FROM juegos WHERE genero IS NOT NULL AND genero!='' GROUP BY genero ORDER BY n DESC LIMIT 10`),
      mediaValoracion: one('SELECT ROUND(AVG(valoracion),1) v FROM juegos WHERE valoracion IS NOT NULL').v,
    }),

    // Config
    'cfg:get': k => (one('SELECT value FROM config WHERE key=?', [k]) || {}).value || null,
    'cfg:set': (k, v) => { run('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)', [k, v == null ? null : String(v)]); return { ok: true }; },

    // Onboarding
    'app:isFirstRun': () => !one("SELECT value FROM config WHERE key='onboardingDone'"),
    'app:completeOnboarding': () => { run("INSERT OR REPLACE INTO config(key,value) VALUES('onboardingDone','1')"); return { ok: true }; },

    // Datos
    'data:export': () => exportData(),
    // Sincronización con la cuenta: la colección entera sube / baja tal cual (no marca cambios pendientes)
    'sync:export': () => exportData(),
    'sync:import': obj => { const r = importColeccion(obj, { replace: true, todo: true }); despuesRellenar(5000); return { ok: true, ...r }; },
    'data:import': (obj, opts) => ({ ok: true, ...importColeccion(obj, opts || { replace: true }) }),
    // Borrar la colección (todo o por partes). Los juegos pertenecen a una plataforma:
    // borrar plataformas implica borrar también sus juegos. Los ajustes se conservan.
    'data:counts': () => ({
      plataformas: one('SELECT COUNT(*) n FROM plataformas').n,
      juegos: one('SELECT COUNT(*) n FROM juegos').n,
      deseos: one('SELECT COUNT(*) n FROM deseos').n,
      accesorios: one('SELECT COUNT(*) n FROM accesorios').n,
    }),
    'data:wipe': (opts = {}) => {
      const o = { plataformas: !!opts.plataformas, juegos: !!opts.juegos || !!opts.plataformas, deseos: !!opts.deseos };
      const antes = handlers['data:counts']();
      queue.length = 0;                                   // descartar búsquedas pendientes de HLTB/ventas
      batch(() => {
        if (o.juegos) db.run('DELETE FROM juegos');
        if (o.plataformas) { db.run('DELETE FROM accesorios'); db.run('DELETE FROM plataformas'); }
        if (o.deseos) db.run('DELETE FROM deseos');
        // Sin consolas → al volver a abrir, el asistente de bienvenida
        if (o.plataformas) db.run("DELETE FROM config WHERE key='onboardingDone'");
      });
      onChange({ type: 'wipe' });
      return { ok: true, borrados: { plataformas: o.plataformas ? antes.plataformas : 0, juegos: o.juegos ? antes.juegos : 0, deseos: o.deseos ? antes.deseos : 0 } };
    },
  };

  // Operaciones que cambian la colección → avisar para que se sincronice con la cuenta
  const MUTA = /^(?:[pjad]:(?:create|update|delete|updateCovers|prestar|devolver|move|hltbFetch|ventasFetch)|data:(?:import|wipe))$/;
  async function handle(channel, ...args) {
    const fn = handlers[channel];
    if (!fn) throw new Error('Operación desconocida: ' + channel);
    const r = await fn(...args);
    if (MUTA.test(channel)) dirty();
    return r;
  }

  // al arrancar, y tras bajar la colección de la cuenta, se buscan las notas que falten (sin prisa)
  let tRell = null;
  function despuesRellenar(ms) { if (!http) return; clearTimeout(tRell); tRell = setTimeout(() => { try { rellenarMetacritic(); } catch (e) { log('[Metacritic]', e.message); } try { rellenarPrecios(); } catch (e) { log('[Precio]', e.message); } }, ms); if (tRell && tRell.unref) tRell.unref(); }
  despuesRellenar(20000);
  return { db, isNew, all, one, run, handle, handlers, importColeccion, exportData, scheduleEnrich, rellenarMetacritic, _queue: queue };
}

module.exports = { createCore, clean, SCHEMA };
