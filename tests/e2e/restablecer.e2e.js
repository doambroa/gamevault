// E2E de «¿Has olvidado la contraseña?»: se pide, el administrador crea un enlace de un solo uso (24 h) y con él
// se pone una contraseña nueva; se cierran las sesiones viejas (web, apps y Créditos Finales).
//   CF_DIR=/ruta/creditos-finales node tests/e2e/restablecer.e2e.js   (sin CF_DIR, una Créditos Finales simulada)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');

const APP = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'shots-restablecer');
fs.mkdirSync(OUT, { recursive: true });
const SRV = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-rst-'));
const PORT = 9500 + Math.floor(Math.random() * 300);
const URL0 = `http://127.0.0.1:${PORT}/gamevault/`;
const CFU = `http://127.0.0.1:${PORT}/creditos/`;
const results = [], errors = [];
let step = 0;
const CUR = {};
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`✔ ${step}. ${name}`); }
  catch (e) { results.push(`✘ ${step}. ${name}\n     → ${e.message.split('\n')[0]}`); try { await CUR.page?.screenshot({ path: path.join(OUT, `FAIL-${step}.png`) }); } catch {} }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assert'); };

// ── Servidor de pruebas: GameVault + Créditos Finales (la de verdad si se da CF_DIR) con las mismas cuentas ──
fs.cpSync(path.join(APP, 'dist/web'), path.join(SRV, 'gamevault'), { recursive: true });
const DATA = path.join(SRV, 'gamevault/data');
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(path.join(SRV, 'creditos/data'), { recursive: true });
const CF_REAL = !!process.env.CF_DIR;
if (CF_REAL) for (const f of ['api.php', 'index.html']) fs.copyFileSync(path.join(process.env.CF_DIR, f), path.join(SRV, 'creditos', f));
else fs.writeFileSync(path.join(SRV, 'creditos/api.php'), '<?php // Créditos Finales (simulada)');
execFileSync('php', ['-r', `
$h = password_hash('prueba1', PASSWORD_DEFAULT);
$u = []; foreach (['soiber'=>'soiber','luigi64'=>'Luigi64','yoshi'=>'Yoshi'] as $k=>$d) $u[$k] = ['hash'=>$h,'display'=>$d,'created'=>'2026-10-31','public'=>false];
file_put_contents($argv[1].'/users.json', json_encode($u));
foreach (array_keys($u) as $k) file_put_contents($argv[1]."/u_$k.json", json_encode(['version'=>1,'years'=>new stdClass()]));`, path.join(SRV, 'creditos/data')]);
const php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', SRV], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' } });
const leer = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const resets = () => leer(path.join(DATA, 'resets.json'));

// API con su propia cookie (o token de app)
function cliente(base = URL0) {
  let cookie = '', token = '';
  const f = async (action, body, extra = {}) => {
    const h = { 'X-GV': '1', 'Content-Type': 'application/json', Cookie: cookie };
    if (token) h['X-GV-Token'] = token;
    const q = new URLSearchParams({ action, ...(extra.params || {}) });
    const r = await fetch(base + 'api.php?' + q, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, j: await r.json().catch(() => null) };
  };
  f.setToken = t => { token = t; };
  return f;
}
async function entrar(page, user, pass = 'prueba1') {
  await page.goto(URL0);
  await page.locator('.gv-gate').waitFor({ timeout: 20000 });
  await page.locator('.gv-gate input[autocomplete=username]').fill(user);
  await page.locator('.gv-gate input[type=password]').fill(pass);
  await page.locator('.gv-gate form button[type=submit]').click();
  try { await page.locator('h1.page-title').first().waitFor({ timeout: 8000 }); }
  catch { await page.locator('.ob-cuenta').click(); await page.locator('h1.page-title').first().waitFor({ timeout: 30000 }); }
}

(async () => {
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  const nuevo = async () => { const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' }); const p = await c.newPage(); p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('dialog', d => d.accept()); CUR.page = p; return p; };

  // sesiones de Luigi abiertas antes del cambio: web (cookie), app (token) y Créditos Finales
  const webViejo = cliente(); assert((await webViejo('login', { user: 'luigi64', pass: 'prueba1' })).status === 200);
  const appVieja = cliente(); const lt = await appVieja('login', { user: 'luigi64', pass: 'prueba1', token: true, device: 'Móvil de Luigi' }); appVieja.setToken(lt.j.token);
  const cfViejo = cliente(CFU);
  if (CF_REAL) assert((await cfViejo('login', { user: 'luigi64', pass: 'prueba1' })).status === 200, 'login en CF');

  let page = await nuevo();
  await check('Pantalla de entrada: «¿Has olvidado la contraseña?» → con un usuario que no existe, lo dice', async () => {
    await page.goto(URL0);
    await page.locator('.gv-gate').waitFor({ timeout: 20000 });
    await page.locator('.gv-olvide').click();
    await page.locator('.gv-olvido').waitFor();
    await page.locator('.gv-olvido input[autocomplete=username]').fill('nadie');
    await page.locator('.gv-olvido button[type=submit]').click();
    await page.locator('.gv-olvido .gv-error').waitFor({ timeout: 8000 });
    assert(/No hay ninguna cuenta/.test(await page.locator('.gv-olvido .gv-error').innerText()));
  });

  await check('Luigi lo pide (con mensaje): le dice que ya está avisado el administrador; a soiber le llega el aviso', async () => {
    await page.locator('.gv-olvido input[autocomplete=username]').fill('Luigi64');
    await page.locator('.gv-olvido input').nth(1).fill('Soy Luigi, mándamelo por Telegram');
    await page.locator('.gv-olvido button[type=submit]').click();
    await page.locator('.gv-olvido-ok').waitFor({ timeout: 8000 });
    assert(/ya le ha llegado el aviso/.test(await page.locator('.gv-olvido-ok').innerText()));
    await page.screenshot({ path: path.join(OUT, '01-pedido.png') });
    const r = resets(); assert(r.peticiones.length === 1 && r.peticiones[0].user === 'luigi64' && r.peticiones[0].estado === 'pendiente', JSON.stringify(r));
    const n = leer(path.join(DATA, 'notifs.json')).soiber || [];
    assert(n.length === 1 && n[0].tipo === 'reset' && /Luigi64 ha olvidado su contraseña: «Soy Luigi/.test(n[0].texto), JSON.stringify(n));
    // si lo vuelve a pedir enseguida, no se repite el aviso
    await cliente()('reset_pedir', { user: 'luigi64' });
    assert((leer(path.join(DATA, 'notifs.json')).soiber || []).length === 1, 'aviso repetido');
    assert(resets().peticiones.length === 1, 'petición repetida');
  });

  await check('Solo el administrador ve las peticiones y crea enlaces', async () => {
    const y = cliente(); await y('login', { user: 'yoshi', pass: 'prueba1' });
    assert((await y('reset_lista')).status === 403 && (await y('reset_enlace', { user: 'luigi64' })).status === 403 && (await y('reset_anular', { id: 'x' })).status === 403);
    assert((await cliente()('reset_lista')).status === 401);
  });

  let enlace = '';
  page = await nuevo();
  await check('Admin (Comunidad): la petición con su mensaje → «Crear enlace» → mensaje listo para copiar; en el servidor solo la huella', async () => {
    await entrar(page, 'soiber');
    await page.goto(URL0 + '#/comunidad');
    await page.locator('.gv-reset-admin').waitFor({ timeout: 20000 });
    const fila = page.locator('.gv-reset-admin .gv-admin-row', { hasText: 'Luigi64' }).first();
    assert(/Soy Luigi, mándamelo por Telegram/.test(await fila.innerText()), await fila.innerText());
    await fila.locator('button', { hasText: 'Crear enlace' }).click();
    await page.locator('.gv-reset-nuevo textarea').waitFor({ timeout: 8000 });
    const msg = await page.locator('.gv-reset-nuevo textarea').inputValue();
    const m = msg.match(/https?:\/\/\S+#\/restablecer\/([a-f0-9]{48})/);
    assert(/^Hola Luigi64, aquí tienes el enlace/.test(msg) && m, msg);
    enlace = m[0];
    await page.screenshot({ path: path.join(OUT, '02-admin.png') });
    const r = resets();
    assert(!JSON.stringify(r).includes(m[1]), 'el enlace no se guarda en claro');
    assert(Object.keys(r.enlaces).length === 1 && r.peticiones[0].estado === 'enlace', JSON.stringify(r));
    assert(await page.locator('.gv-reset-admin .gv-admin-row', { hasText: 'lo pidió' }).count() === 0, 'la petición ya no sale como pendiente');
    assert(await page.locator('.gv-reset-admin .gv-admin-row', { hasText: 'caduca el' }).count() === 1, 'sale entre los enlaces sin usar');
  });

  const ctxL = await browser.newContext({ viewport: { width: 420, height: 860 }, colorScheme: 'dark', isMobile: true });
  const pl = await ctxL.newPage(); CUR.page = pl; pl.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await check('Luigi abre el enlace (móvil): su cuenta; avisa si no coinciden o es corta; la guarda y entra ya con ella', async () => {
    await pl.goto(enlace.replace(/^https?:\/\/[^/]+\/gamevault\//, URL0));
    await pl.locator('.gv-reset-quien').waitFor({ timeout: 20000 });
    assert(/Luigi64/.test(await pl.locator('.gv-reset-quien').innerText()));
    const [a, b] = [pl.locator('.gv-reset input').nth(0), pl.locator('.gv-reset input').nth(1)];
    await a.fill('corta'); await b.fill('corta'); await pl.locator('.gv-reset button[type=submit]').click();
    assert(/al menos 6/.test(await pl.locator('.gv-reset .gv-error').innerText()));
    await a.fill('nuevaClave9'); await b.fill('otraCosa9'); await pl.locator('.gv-reset button[type=submit]').click();
    assert(/no coinciden/.test(await pl.locator('.gv-reset .gv-error').innerText()));
    await pl.screenshot({ path: path.join(OUT, '03-poner.png') });
    await b.fill('nuevaClave9'); await pl.locator('.gv-reset button[type=submit]').click();
    await pl.locator('.gv-reset .gv-olvido-ok').waitFor({ timeout: 10000 });
    await pl.screenshot({ path: path.join(OUT, '04-hecho.png') });
    const me = await pl.evaluate(() => fetch('api.php?action=me', { headers: { 'X-GV': '1' } }).then(r => r.json()));
    assert(me.user === 'luigi64', 'ya ha entrado: ' + JSON.stringify(me).slice(0, 80));
  });

  await check('La contraseña vieja ya no vale y la nueva sí; las sesiones viejas (web y app) se han cerrado', async () => {
    assert((await cliente()('login', { user: 'luigi64', pass: 'prueba1' })).status === 401, 'la vieja');
    assert((await cliente()('login', { user: 'luigi64', pass: 'nuevaClave9' })).status === 200, 'la nueva');
    const w = await webViejo('me'); assert(!w.j.user, 'la sesión web de antes sigue abierta: ' + JSON.stringify(w.j).slice(0, 60));
    const a = await appVieja('me'); assert(!a.j.user, 'la app de antes sigue dentro');
    assert(!Object.values(leer(path.join(DATA, 'tokens.json'))).some(t => t.user === 'luigi64' && t.device === 'Móvil de Luigi'), 'su token sigue');
    const n = leer(path.join(DATA, 'notifs.json')).soiber || [];
    assert(n.some(x => /ya ha puesto su contraseña nueva/.test(x.texto)), 'aviso al admin');
    // las de otros no se tocan
    assert((await cliente()('login', { user: 'yoshi', pass: 'prueba1' })).status === 200);
  });

  await check('Créditos Finales: la sesión de antes se cierra, entra con la nueva y enseña «¿Has olvidado la contraseña?»', async () => {
    if (!CF_REAL) { results.push('   (sin CF_DIR: se salta)'); return; }
    const c = await cfViejo('me'); assert(!c.j.user, 'la sesión de CF sigue: ' + JSON.stringify(c.j).slice(0, 80));
    const cf = cliente(CFU);
    assert((await cf('login', { user: 'luigi64', pass: 'nuevaClave9' })).status === 200, 'CF con la nueva');
    assert((await cliente(CFU)('login', { user: 'luigi64', pass: 'prueba1' })).status === 401, 'CF con la vieja');
    const p = await nuevo();
    await p.goto(CFU);
    await p.locator('#aOlvido').waitFor({ state: 'visible', timeout: 15000 });
    assert(/gamevault\/#\/olvide$/.test(await p.locator('#aOlvido').getAttribute('href')));
    await p.locator('#aOlvido').click();
    await p.locator('.gv-olvido').waitFor({ timeout: 20000 });   // llega directo al formulario de GameVault
    await p.screenshot({ path: path.join(OUT, '05-desde-cf.png') });
  });

  await check('El enlace no vale dos veces; uno caducado o anulado tampoco; un enlace inventado tampoco', async () => {
    const t = enlace.split('/').pop();
    let r = await cliente()('reset_cambiar', { t, pass: 'otraMas99' }); assert(r.status === 404, 'reutilizado: ' + r.status);
    r = await cliente()('reset_info', null, { params: { t: 'a'.repeat(48) } }); assert(r.status === 404);
    r = await cliente()('reset_info', null, { params: { t: '../../etc' } }); assert(r.status === 404);
    // admin crea otro para Yoshi, lo caducamos a mano
    const A = cliente(); await A('login', { user: 'soiber', pass: 'prueba1' });
    let e = await A('reset_enlace', { user: 'yoshi' }); const ty = e.j.link.split('/').pop();
    assert((await cliente()('reset_info', null, { params: { t: ty } })).j.user === 'yoshi');
    const rr = resets(); for (const h in rr.enlaces) rr.enlaces[h].caduca = new Date(Date.now() - 1000).toISOString(); fs.writeFileSync(path.join(DATA, 'resets.json'), JSON.stringify(rr));
    assert((await cliente()('reset_info', null, { params: { t: ty } })).status === 404, 'caducado');
    // y otro que se anula
    e = await A('reset_enlace', { user: 'yoshi' }); const tz = e.j.link.split('/').pop();
    const lista = await A('reset_lista'); assert(lista.j.enlaces.length === 1, 'solo el vivo: ' + JSON.stringify(lista.j.enlaces));
    await A('reset_anular', { id: lista.j.enlaces[0].id });
    assert((await cliente()('reset_cambiar', { t: tz, pass: 'loquesea9' })).status === 404, 'anulado');
    assert((await cliente()('login', { user: 'yoshi', pass: 'prueba1' })).status === 200, 'la de Yoshi no ha cambiado');
  });

  await check('Página de un enlace que no vale: lo explica y ofrece volver', async () => {
    const p = await nuevo();
    await p.goto(URL0 + '#/restablecer/' + 'b'.repeat(48));
    await p.locator('.gv-reset-mal').waitFor({ timeout: 15000 });
    assert(/ya se usó, caducó/.test(await p.locator('.gv-reset-mal').innerText()));
    assert(await p.locator('.gv-reset button', { hasText: 'Ir a GameVault' }).count() === 1);
  });

  await browser.close();
  php.kill();
  console.log(results.join('\n'));
  if (errors.length) console.log('\nErrores en la página:\n' + [...new Set(errors)].join('\n'));
  const fallos = results.filter(r => r.startsWith('✘')).length;
  console.log(`\n${results.filter(r => /^✔/.test(r)).length}/${results.filter(r => /^[✔✘]/.test(r)).length} bien`);
  process.exit(fallos || errors.length ? 1 : 0);
})().catch(e => { console.error(e); php.kill(); process.exit(1); });
