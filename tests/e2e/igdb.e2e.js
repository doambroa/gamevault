// E2E del buscador IGDB (a través de api.php, con un IGDB de mentira), la lista de plataformas con miniaturas y el precio de salida.
//   node tests/e2e/igdb.e2e.js   ·   SIN_CURL=1 node tests/e2e/igdb.e2e.js (PHP sin curl, como viene XAMPP)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { spawn, execFileSync } = require('child_process');
const elegirPlat = require('./elegirPlat');

const APP = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'shots-igdb');
fs.mkdirSync(OUT, { recursive: true });
const SRV = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-igdb-'));
const PORT = 9500 + Math.floor(Math.random() * 300), PIG = PORT + 400;
const URL0 = `http://127.0.0.1:${PORT}/gamevault/`;
const results = [], errors = []; let step = 0; const CUR = {};
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`✔ ${step}. ${name}`); }
  catch (e) { results.push(`✘ ${step}. ${name}\n     → ${e.message.split('\n').slice(0, 3).join(' ')}`); try { await CUR.page?.screenshot({ path: path.join(OUT, `FAIL-${step}.png`) }); } catch {} }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assert'); };

// ── IGDB de mentira: exige las cabeceras, rechaza campos retirados y entiende search / name ~ *"…"* / platforms = (…) ──
const T = f => Date.parse(f) / 1000;
const J = (id, name, plats, fecha, x = {}) => ({ id, name, platforms: plats.map(p => ({ id: p[0], name: p[1] })), first_release_date: T(fecha), cover: { id, image_id: 'co' + id }, screenshots: [{ image_id: 'sc' + id + 'a' }, { image_id: 'sc' + id + 'b' }],
  genres: [{ name: 'Sport' }], involved_companies: [{ developer: false, company: { name: 'Distribuidora' } }, { developer: true, company: { name: 'Camelot' } }], summary: 'Resumen de ' + name, game_type: 0, total_rating_count: 5, ...x });
const S2 = [508, 'Nintendo Switch 2'], S1 = [130, 'Nintendo Switch'], N64 = [4, 'Nintendo 64'];
const JUEGOS = [
  J(1, 'Mario Tennis Fever', [S2], '2026-02-12', { release_dates: [{ date: T('2026-02-11'), platform: 508, release_region: { region: 'japan' } }, { date: T('2026-02-12'), platform: 508, release_region: { region: 'worldwide' } }] }),
  J(2, 'Mario Tennis Aces', [S1], '2018-06-22', { total_rating_count: 300 }), J(3, 'Mario Tennis', [N64], '2000-07-21'),
  J(4, 'Mario Tennis Fever: Nueva pista', [S2], '2026-05-01', { game_type: 1 }),
  J(5, "Fire Emblem: Fortune's Weave", [S2], '2026-09-17', { genres: [{ name: 'Strategy' }, { name: 'Role-playing (RPG)' }], alternative_names: [{ name: 'Fire Emblem Manshi Senko' }] }),
  J(6, 'Fire Emblem Engage', [S1], '2023-01-20'),
];
const IG = { tokens: 0, consultas: [], modo: '', valido: null };
const igdb = http.createServer((q, r) => {
  let b = ''; q.on('data', d => { b += d; }); q.on('end', () => {
    const j = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url === '/token') { const p = new URLSearchParams(b); if (p.get('client_secret') !== 'secretodeprueba123456' || p.get('client_id') !== 'clientedeprueba12345') return j(403, { message: 'invalid client secret' }); IG.valido = 'tok' + (++IG.tokens); return j(200, { access_token: IG.valido, expires_in: 5000000 }); }
    if (IG.modo === 'caido') return j(503, {});
    if (q.headers['client-id'] !== 'clientedeprueba12345' || q.headers.authorization !== 'Bearer ' + IG.valido) return j(401, { message: 'Authorization Failure' });
    IG.consultas.push(b);
    if (IG.modo === 'sincampos' && /release_region/.test(b)) return j(400, [{ title: 'Invalid Field' }]);
    if (/\b(category|collection|follows|status)\b/.test(b.split(';')[0]) || !/;\s*$/.test(b)) return j(400, [{ title: 'Syntax Error' }]);
    const s = b.match(/^search "([^"]+)";/), n = b.match(/name ~ \*"([^"]+)"\*/), p = b.match(/platforms = \(([\d,]+)\)/);
    const pl = p && p[1].split(',').map(Number); const norm = x => x.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    j(200, JUEGOS.filter(g => (!pl || g.platforms.some(x => pl.includes(x.id))) && (s ? norm(s[1]).split(' ').every(w => norm(g.name).split(' ').includes(w))
      : [g.name, ...(g.alternative_names || []).map(a => a.name)].some(x => x.toLowerCase().includes(n[1].toLowerCase())))));
  });
}).listen(PIG, '127.0.0.1');

fs.cpSync(path.join(APP, 'dist/web'), path.join(SRV, 'gamevault'), { recursive: true });
const DATA = path.join(SRV, 'gamevault/data'); fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(path.join(SRV, 'creditos/data'), { recursive: true });
fs.writeFileSync(path.join(SRV, 'creditos/api.php'), '<?php // simulada');
execFileSync('php', ['-r', `$h = password_hash('prueba1', PASSWORD_DEFAULT); $u = []; foreach (['soiber','luigi64'] as $k) $u[$k] = ['hash'=>$h,'display'=>$k,'created'=>'2026-10-31','public'=>false]; file_put_contents($argv[1].'/users.json', json_encode($u));`, path.join(SRV, 'creditos/data')]);
const php = spawn('php', [...(process.env.SIN_CURL ? ['-d', 'disable_functions=curl_init,curl_multi_init'] : []), '-S', `127.0.0.1:${PORT}`, '-t', SRV], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4', GV_IGDB_FALSO: `http://127.0.0.1:${PIG}`, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } });

async function sesion(user) {
  let cookie = '';
  const f = async (q, body) => {
    const r = await fetch(URL0 + 'api.php?action=' + q, { method: body ? 'POST' : 'GET', headers: { 'X-GV': '1', 'Content-Type': 'application/json', Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, j: await r.json().catch(() => null) };
  };
  if (user) { const l = await f('login', { user, pass: 'prueba1' }); if (l.status !== 200) throw new Error('login ' + l.status); }
  return f;
}
const CLAVES = { id: 'clientedeprueba12345', secreto: 'secretodeprueba123456' };
const PNG = fs.existsSync('/tmp/i-portada.jpg') ? fs.readFileSync('/tmp/i-portada.jpg') : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

(async () => {
  await new Promise(r => setTimeout(r, 700));
  const admin = await sesion('soiber'), otro = await sesion('luigi64'), nadie = await sesion();
  await check('Servidor: sin claves responde 412; solo el administrador puede ponerlas; sin cuenta no se busca', async () => {
    assert((await admin('juegos_buscar&q=mario')).status === 412);
    assert((await otro('igdb_guardar', CLAVES)).status === 403); assert((await otro('igdb_estado')).status === 403);
    assert((await nadie('juegos_buscar&q=mario')).status === 401);
  });
  await check('Servidor: rechaza claves malas sin guardarlas; las buenas se prueban, se guardan y nunca se devuelven', async () => {
    let r = await admin('igdb_guardar', { id: CLAVES.id, secreto: 'secretoequivocado999' }); assert(r.status === 400 && /no acepta/.test(r.j.error), JSON.stringify(r.j));
    assert((await admin('igdb_guardar', { id: 'x', secreto: 'y' })).status === 400);
    assert(!(await admin('igdb_estado')).j.configurado);
    r = await admin('igdb_guardar', CLAVES); assert(r.j.ok && r.j.prueba === 'Mario Tennis Fever', JSON.stringify(r.j));
    const e = await admin('igdb_estado'); assert(e.j.configurado && !JSON.stringify([r.j, e.j]).includes('deprueba'), 'se filtra la clave');
  });
  await check('Servidor: busca a medio escribir, solo de la consola, sin DLC, con fecha de su consola y sin apóstrofos', async () => {
    let r = (await otro('juegos_buscar&plat=switch-2&q=' + encodeURIComponent('mario ten'))).j;
    assert(r.juegos.length === 1 && r.juegos[0].nombre === 'Mario Tennis Fever', JSON.stringify(r));
    const g = r.juegos[0]; assert(g.fecha === '2026-02-12' && g.genero === 'Deportes' && g.desarrolladora === 'Camelot' && /t_cover_big_2x\/co1\.jpg$/.test(g.portada) && g.capturas.length === 2, JSON.stringify(g));
    r = (await otro('juegos_buscar&plat=switch-2&q=' + encodeURIComponent('Fire Emblem Fortunes Weave'))).j; assert(r.juegos[0]?.nombre === "Fire Emblem: Fortune's Weave" && r.juegos[0].genero === 'RPG', JSON.stringify(r));
    r = (await otro('juegos_buscar&q=' + encodeURIComponent('Mario Tennis'))).j; assert(r.juegos.length === 3 && r.juegos[0].nombre === 'Mario Tennis' && r.juegos[1].nombre === 'Mario Tennis Aces', r.juegos.map(x => x.nombre).join());
    r = await otro('juegos_buscar&q=' + encodeURIComponent('"; fields *; where id=1; ')); assert(r.status === 200, 'comillas: ' + r.status); assert(!IG.consultas.some(c => /fields \*/.test(c)), 'inyección');
  });
  await check('Servidor: permiso caducado → se renueva solo; campo retirado por IGDB → sigue; IGDB caído → error claro', async () => {
    const t = IG.tokens; IG.valido = 'otro'; let r = await otro('juegos_buscar&q=mario'); assert(r.status === 200 && r.j.juegos.length && IG.tokens === t + 1, 'renovar');
    IG.modo = 'sincampos'; r = await otro('juegos_buscar&q=mario'); assert(r.status === 200 && r.j.juegos.length, 'campos');
    IG.modo = 'caido'; r = await otro('juegos_buscar&q=mario'); assert(r.status === 502 && /503/.test(r.j.error), JSON.stringify(r.j)); IG.modo = '';
  });
  await check('Las claves no van en la copia semanal del servidor', async () => {
    const r = await admin('backup_now', {}); assert(r.status === 200, JSON.stringify(r.j));
    const d = path.join(DATA, 'backups'); const f = fs.readdirSync(d).filter(x => x.startsWith('gamevault-')).pop();
    const t = require('zlib').gunzipSync(fs.readFileSync(path.join(d, f))).toString(); assert(!t.includes('deprueba') && !t.includes('igdb.json'));
  });
  await admin('igdb_guardar', { borrar: true });

  const br = await chromium.launch();
  const abre = async (user, opts = {}) => {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', ...opts });
    const rawg = [], tiendas = [];
    await ctx.route(/images\.igdb\.com|media\.rawg\.io/, r => r.fulfill({ contentType: 'image/png', body: PNG }));
    await ctx.route(/api\.rawg\.io/, r => { rawg.push(r.request().url()); const u = r.request().url(); r.fulfill({ json: /games\/\d+\/screenshots/.test(u) ? { results: [] } : /games\/\d+/.test(u) ? { id: 9, name: 'Juego de RAWG', background_image: 'https://media.rawg.io/media/games/a.jpg', released: '2001-01-01' } : { results: [{ id: 9, name: 'Juego de RAWG', background_image: 'https://media.rawg.io/media/games/a.jpg', released: '2001-01-01' }] } }); });
    await ctx.route('**/proxy.php*', async r => {
      if (r.request().method() !== 'POST') return r.fulfill({ json: { gamevault: true, curl: true } });
      const u = r.request().postDataJSON().url; let t = '{}';
      if (/searching\.nintendo/.test(u)) { tiendas.push(u); t = JSON.stringify({ response: { docs: [{ title: 'Mario Tennis Fever', system_names_txt: ['Nintendo Switch 2'], price_regular_f: 34.99, nsuid_txt: ['70010000105870', '70070000000001'] }] } }); }
      if (/api\.ec\.nintendo/.test(u)) t = JSON.stringify({ prices: [{ regular_price: { raw_value: '69.99' } }] });
      if (/api\.rawg/.test(u)) t = '{"results":[]}';
      r.fulfill({ json: { status: 200, text: t } });
    });
    const page = await ctx.newPage(); CUR.page = page;
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/400|412|401|404|502/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.goto(URL0);
    await page.evaluate(async u => { await fetch('api.php?action=login', { method: 'POST', headers: { 'X-GV': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ user: u, pass: 'prueba1' }) }); }, user);
    await page.reload();
    await page.waitForFunction(() => window.api?.plataformas);
    await page.waitForTimeout(1200);
    if (!(await page.evaluate(() => window.api.plataformas.getAll())).length) {
      await page.evaluate(async () => {
        for (const [n, p, s] of [['Dreamcast', 60, null], ['Nintendo 64', null, null], ['Switch', 250, null], ['Switch 2', 400, 499.99], ['PlayStation 2', null, null], ['Consola rara', null, null], ['Switch Lite', null, null]])
          await window.api.plataformas.create({ nombre: n, precio: p, precioSalida: s, imagenes: [] });
        await (window.api.app.completeOnboarding || (() => {}))();
      });
      await page.waitForTimeout(2500);
    }
    await page.goto(URL0 + '#/juegos'); await page.reload(); await page.getByRole('button', { name: /Nuevo juego/ }).waitFor();
    return { ctx, page, rawg, tiendas };
  };
  const A = await abre('soiber'); const page = A.page;
  const nuevo = async p => { await p.getByRole('button', { name: /Nuevo juego/ }).click(); await p.waitForTimeout(500); return p.locator('.modal-box'); };   // espera a que acabe la animación de apertura

  await check('Lista de plataformas: miniatura transparente junto a cada nombre; teclado, escribir el nombre y Escape', async () => {
    const m = await nuevo(page); await m.locator('.ps-btn').click();
    const ops = m.locator('.ps-op'); assert(await ops.count() === 8, 'opciones ' + await ops.count());
    const f = async n => ops.filter({ hasText: n }).first().locator('img').count();
    for (const n of ['Dreamcast', 'Nintendo 64', 'Switch 2', 'PlayStation 2']) assert(await f(n) === 1, 'sin miniatura: ' + n);
    assert(await f('Consola rara') === 0);
    await page.waitForFunction(() => [...document.querySelectorAll('.ps-op img')].every(i => i.complete && i.naturalWidth > 0));
    await page.screenshot({ path: path.join(OUT, '1-plataformas.png') });
    assert(await page.evaluate(() => document.querySelector('.modal-body').scrollTop === 0), 'la ventana se desplaza al abrir');
    await page.keyboard.press('Escape'); assert(await m.locator('.ps-lista').count() === 0 && await m.count() === 1, 'Escape cierra solo la lista');
    await page.keyboard.type('dream'); await page.keyboard.press('Enter'); assert((await m.locator('.ps-btn').innerText()).trim() === 'Dreamcast', await m.locator('.ps-btn').innerText());
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); assert((await m.locator('.ps-btn').innerText()).trim() !== 'Dreamcast');
    await m.getByRole('button', { name: 'Cancelar' }).click();
  });
  await check('Sin IGDB configurado se sigue buscando en RAWG', async () => {
    const m = await nuevo(page); await elegirPlat(m, 'Dreamcast');
    await m.getByPlaceholder('Escribe el nombre del juego…').fill('Juego'); await m.locator('.sug-item', { hasText: 'Juego de RAWG' }).waitFor(); await m.getByText('Datos de RAWG').waitFor();
    assert(A.rawg.some(u => /platforms=106/.test(u))); await m.getByRole('button', { name: 'Cancelar' }).click();
  });
  await check('Ajustes (administrador): pegar las claves, error claro si están mal, y «Funciona»', async () => {
    await page.locator('.sidebar-action', { hasText: 'Ajustes' }).click(); const m = page.locator('.modal-box');
    await m.getByText('Buscador de juegos: IGDB').waitFor();
    await m.getByLabel(/Client ID/).fill(CLAVES.id); await m.getByLabel(/Client Secret/).fill('secretoequivocado999'); await m.getByRole('button', { name: 'Probar y guardar' }).click();
    await m.getByText(/Twitch no acepta esas claves/).waitFor(); await page.screenshot({ path: path.join(OUT, '2-ajustes.png') });
    await m.getByLabel(/Client Secret/).fill(CLAVES.secreto); await m.getByRole('button', { name: 'Probar y guardar' }).click();
    await m.getByText('Funciona. Búsqueda de prueba: ha encontrado «Mario Tennis Fever».').waitFor(); await m.getByText('Activado para todos').waitFor();
    await page.screenshot({ path: path.join(OUT, '3-ajustes-ok.png') }); await m.locator('.modal-close').click();
  });
  await check('Nuevo juego: IGDB encuentra Mario Tennis Fever en Switch 2, autorrellena y pone 69,99 € de salida sin tocar lo pagado', async () => {
    const antes = A.rawg.length; const m = await nuevo(page); await elegirPlat(m, 'Switch 2');
    await m.getByLabel(/Lo que pagué/).count();
    const pagado = m.locator('.field', { hasText: 'Lo que pagué' }).last().locator('input'); await pagado.fill('45');
    await m.getByPlaceholder('Escribe el nombre del juego…').fill('mario ten'); const it = m.locator('.sug-item', { hasText: 'Mario Tennis Fever' }); await it.waitFor(); await m.getByText('Datos de IGDB').waitFor();
    assert(A.rawg.length === antes, 'no debe preguntar a RAWG'); await page.screenshot({ path: path.join(OUT, '4-igdb.png') });
    await it.dispatchEvent('mousedown'); await m.getByText('Precio oficial en Nintendo: 69,99 €').waitFor();
    assert(await m.locator('#jf-salida').inputValue() === '69.99' && await pagado.inputValue() === '45');
    await m.locator('#jf-salida').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, '5-precio.png') });
    await m.getByRole('button', { name: 'Crear juego' }).click(); await m.waitFor({ state: 'detached' });
    const j = (await page.evaluate(() => window.api.juegos.getAll({}))).find(x => x.nombre === 'Mario Tennis Fever');
    assert(j.precio === 45 && j.precioSalida === 69.99 && j.precioSalidaFuente === 'Nintendo' && j.desarrolladora === 'Camelot' && j.fechaLanzamiento === '2026-02-12' && JSON.parse(j.imagenes).length === 3, JSON.stringify(j));
  });
  await check('PlayStation 2: sin precio exacto enseña «≈ 60 €» sin guardarlo; el puesto a mano se queda', async () => {
    let m = await nuevo(page); await elegirPlat(m, 'PlayStation 2'); await m.getByPlaceholder('Escribe el nombre del juego…').fill('ICO de prueba');
    await m.getByText(/Lo habitual en PlayStation 2: unos 60 €/).waitFor(); await m.getByRole('button', { name: 'Crear juego' }).click(); await m.waitFor({ state: 'detached' });
    const tj = page.locator('.gcard', { hasText: 'Mario Tennis Fever' }); assert(/Salida 69,99 €/.test(await tj.innerText()) && /Pagado 45,00 €/.test(await tj.innerText()), await tj.innerText());
    await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, '6-caratulas.png') });
    await page.locator('.seg-btn', { hasText: 'Tabla' }).click(); const fila = page.locator('tr', { hasText: 'ICO de prueba' }); await fila.getByText('≈ 60 €').waitFor();
    const j = (await page.evaluate(() => window.api.juegos.getAll({}))).find(x => x.nombre === 'ICO de prueba'); assert(j.precioSalida == null);
    await page.screenshot({ path: path.join(OUT, '6-tabla.png') });
    await fila.locator('td.td-name').click(); await page.locator('.jp-panel').getByText('lo habitual en PlayStation 2').waitFor(); await page.screenshot({ path: path.join(OUT, '7-ficha.png') });
    await page.locator('.jp-panel').getByTitle('Editar').click(); m = page.locator('.modal-box'); await m.locator('#jf-salida').fill('59.99'); await m.getByRole('button', { name: 'Guardar cambios' }).click(); await m.waitFor({ state: 'detached' });
    await fila.getByText('59,99 €').waitFor();
  });
  await check('Consolas: precio de salida y lo pagado, corrige los 499,99 € de la Switch 2, pesetas, y no inventa el de otro modelo', async () => {
    await page.goto(URL0 + '#/plataformas'); const t = n => page.locator('.plat-card', { has: page.getByText(n, { exact: true }) }).first().innerText();
    await page.getByText('Consola rara').waitFor(); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, '8-consolas.png') });
    assert(/Salió a 469,99 €[\s\S]*Pagado 400,00/.test(await t('Switch 2')), await t('Switch 2')); assert(/240,34/.test(await t('Dreamcast')) && /Pagado 60/.test(await t('Dreamcast')));
    assert(!/Salió/.test(await t('Switch Lite')) && !/Salió/.test(await t('Consola rara')));
    await page.getByText('Dreamcast', { exact: true }).first().click(); await page.getByText('(39.990 pesetas)').waitFor(); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, '9-dreamcast.png') });
  });
  await check('Deseos: misma lista con miniaturas (mías y otras) y búsqueda en IGDB', async () => {
    await page.goto(URL0 + '#/deseos'); await page.getByRole('button', { name: /Añadir deseo/ }).click(); const m = page.locator('.modal-box');
    await m.locator('.ps-btn').click(); await m.getByText('Mis consolas').waitFor(); await m.getByText('Otras consolas').waitFor(); assert(await m.locator('.ps-op img').count() > 40); await page.screenshot({ path: path.join(OUT, '10-deseos.png') });
    await page.keyboard.press('Escape'); await elegirPlat(m, 'Switch 2'); await m.getByPlaceholder('Escribe el nombre del juego…').fill('fire emb');
    await m.locator('.sug-item', { hasText: "Fortune's Weave" }).dispatchEvent('mousedown'); await m.getByText('✅ Datos completados desde IGDB').waitFor();
    await page.waitForTimeout(400); await m.getByPlaceholder('Escribe el nombre del juego…').fill('mario ten'); await m.locator('.sug-item', { hasText: 'Mario Tennis Fever' }).dispatchEvent('mousedown'); await m.getByText('Precio oficial en Nintendo: 69,99 €').waitFor();
    await m.locator('.field', { hasText: 'Lo que espero pagar' }).last().locator('input').fill('50'); await m.locator('#df-salida').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, '10b-deseo-precio.png') });
    await m.getByRole('button', { name: 'Añadir a deseos' }).click(); const f = page.locator('tr', { hasText: 'Mario Tennis Fever' }); await f.getByText('69,99 €').waitFor(); await f.getByText('~50.00 €').waitFor();
    // uno de antes, sin precio: se rellena solo; al pasar a la colección conserva el de salida
    const r = await page.evaluate(async () => { const d = await window.api.deseos.create({ nombre: 'Mario Tennis Fever', plataforma: 'Switch 2', notas: 'viejo' }); const x = await window.api.deseos.precio(d.id);
      const e = await window.api.deseos.update({ id: d.id, precioEstimado: 30 }); const p = (await window.api.plataformas.getAll()).find(p => p.nombre === 'Switch 2'); const mv = await window.api.deseos.moveToCollection({ id: d.id, plataformaId: p.id }); const j = (await window.api.juegos.getAll({})).find(j => j.id === mv.juegoId); return [d.precioSalida, x.precioSalida, e.precioSalida, e.precioSalidaFuente, e.notas, j.precioSalida, j.precio]; });
    assert(JSON.stringify(r) === JSON.stringify([null, 69.99, 69.99, 'Nintendo', 'viejo', 69.99, 30]), JSON.stringify(r));
  });
  await A.ctx.close();
  await check('Móvil y un amigo: la lista cabe y se toca; no ve las claves; si IGDB cae, busca en RAWG', async () => {
    const B = await abre('luigi64', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const p = B.page;
    IG.modo = 'caido'; const m = await nuevo(p); await m.locator('.ps-btn').tap(); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, '11-movil.png') });
    const b = await m.locator('.ps-lista').boundingBox(); assert(b.x >= 0 && b.x + b.width <= 390 && b.y + b.height <= 780, JSON.stringify(b));
    await m.locator('.ps-op', { hasText: 'Nintendo 64' }).tap(); await m.getByPlaceholder('Escribe el nombre del juego…').fill('Juego'); await m.locator('.sug-item', { hasText: 'Juego de RAWG' }).waitFor(); IG.modo = '';
    await m.getByRole('button', { name: 'Cancelar' }).click(); assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'desborda');
    await B.ctx.close();
  });
  await br.close(); php.kill(); igdb.close();
  console.log(results.join('\n')); if (errors.length) console.log('\nErrores de consola:\n' + [...new Set(errors)].join('\n'));
  const mal = results.filter(r => r.startsWith('✘')).length; console.log(`\n${results.length - mal}/${results.length}`); process.exit(mal || errors.length ? 1 : 0);
})().catch(e => { console.error(results.join('\n')); console.error(e); php.kill(); process.exit(1); });
