// E2E del listado de temas ya usados: plegado, localizable con el Ctrl+F del navegador, y fuera al terminar el reto.
//   xvfb-run -a node tests/e2e/temas.e2e.js          (GV_RETOS=/ruta/retos.json para probar con datos de verdad)
// El Ctrl+F se prueba con el buscador real de Chromium (webContents.findInPage de Electron) sobre la versión web.
const { chromium, _electron: electron } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');
const APP = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'shots-temas'); fs.mkdirSync(OUT, { recursive: true });
const SRV = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-tem-'));
const PORT = 9800 + Math.floor(Math.random() * 150);
const URL0 = `http://127.0.0.1:${PORT}/gamevault/`;
const results = [], errors = []; let step = 0; const CUR = {};
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`✔ ${step}. ${name}`); }
  catch (e) { results.push(`✘ ${step}. ${name}\n     → ${e.message.split('\n')[0]}`); try { await CUR.page?.screenshot({ path: path.join(OUT, `FAIL-${step}.png`) }); } catch {} }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assert'); };
fs.cpSync(path.join(APP, 'dist/web'), path.join(SRV, 'gamevault'), { recursive: true });
const DATA = path.join(SRV, 'gamevault/data'); fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(path.join(SRV, 'creditos/data'), { recursive: true });
fs.writeFileSync(path.join(SRV, 'creditos/api.php'), '<?php');
execFileSync('php', ['-r', `$h=password_hash('prueba1',PASSWORD_DEFAULT);$u=[];foreach(['soiber','luigi64'] as $k)$u[$k]=['hash'=>$h,'display'=>$k,'created'=>'2026-10-31','public'=>false];file_put_contents($argv[1].'/users.json',json_encode($u));`, path.join(SRV, 'creditos/data')]);
const RF = path.join(DATA, 'retos.json');
const madrid = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
const ap = (yt, titulo) => ({ yt, url: 'https://youtu.be/' + yt, titulo, fecha: new Date().toISOString() });
const dias = Array.from({ length: 31 }, (_, i) => ({ t: 'Frase ' + (i + 1) }));
const R = process.env.GV_RETOS ? JSON.parse(fs.readFileSync(process.env.GV_RETOS, 'utf8')) : { playlists: {
  ver: { id: 'ver', titulo: 'Veranito', estacion: 'verano', inicio: '2024-07-01', estado: 'terminado', dias, aportes: Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, { '@peach': ap('VERANO' + String(i).padStart(5, '0'), `Canción de relleno ${i}`) }])) },
  inv: { id: 'inv', titulo: 'Invierno', estacion: 'invierno', inicio: madrid(-2), estado: 'activo', dias, aportes: { 1: { luigi64: ap('INVIERNO001', 'Snowpeak') } } } }, porras: {}, alias: {} };
const act = Object.values(R.playlists).find(p => p.estado === 'activo'), vie = Object.values(R.playlists).find(p => p.estado === 'terminado');
act.inicio = madrid(-4);
for (const d in act.aportes) if (d > 5) delete act.aportes[d];
vie.aportes[14] = { ...(vie.aportes[14] || {}), '@peach': ap('ZQXWVUTSRQ1', 'Pokémon Zafiro Únicum (Tema Rarísimo)') };
act.aportes[6] = { luigi64: ap('MANANAAAAA1', 'Destripe de mañana') };
R.playlists.borr = { id: 'borr', titulo: 'Borrador secreto', estacion: 'otra', inicio: '', estado: 'borrador', dias, aportes: { 1: { soiber: ap('BORRADOR001', 'Tema del borrador') } } };
fs.writeFileSync(RF, JSON.stringify(R));
const total = Object.values(R.playlists).filter(p => p.estado !== 'borrador').reduce((a, p) => a + Object.values(p.aportes).reduce((b, x) => b + Object.keys(x).length, 0), 0) - 1;
const php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', SRV], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' } });
async function entrar(page, user) {
  await page.goto(URL0); await page.locator('.gv-gate').waitFor({ timeout: 20000 });
  await page.locator('.gv-gate input[autocomplete=username]').fill(user);
  await page.locator('.gv-gate input[type=password]').fill('prueba1');
  await page.locator('.gv-gate form button[type=submit]').click();
  try { await page.locator('h1.page-title').first().waitFor({ timeout: 8000 }); }
  catch { await page.locator('.ob-cuenta').click(); await page.locator('h1.page-title').first().waitFor({ timeout: 30000 }); }
  await page.goto(URL0 + '#/retos'); await page.locator('.pl-dia').first().waitFor({ timeout: 20000 });
}
(async () => {
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' })).newPage(); CUR.page = page;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await check('Sale lo primero del reto, plegado, con todos los temas de todos los retos (ni borradores ni lo de mañana)', async () => {
    await entrar(page, 'luigi64');
    assert(await page.evaluate(() => document.querySelector('.pl-view').firstElementChild.classList.contains('tu-box')), 'no es lo primero');
    assert(await page.locator('#temas-usados').getAttribute('hidden') === 'until-found', 'plegado localizable');
    assert((await page.locator('.tu-box').boundingBox()).height < 90, 'plegado no ocupa');
    const t = await page.locator('.tu-lista').textContent();
    const n = await page.locator('.tu-lista li').count();
    assert(n === total, `${n} temas, esperaba ${total}`);
    assert(!/Tema del borrador|Destripe de mañana/.test(t), 'no debe destripar');
    await page.locator('.tu-box').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, '01-plegado.png') });
  });
  await check('Al desplegar: título, reto, día, fecha y quién; el buscador filtra sin acentos; al recargarse la página no se pliega', async () => {
    await page.locator('.tu-cab').click();
    await page.locator('.tu-buscar input').fill('pokemon unicum');
    assert(await page.locator('.tu-lista li').count() === 1);
    const t = await page.locator('.tu-lista li').innerText();
    assert(t.includes(vie.titulo) && /día 14 \(14 \S+ 2024\)/.test(t), t);
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(800);
    assert(await page.locator('.tu-lista li').count() === 1 && await page.locator('#temas-usados').getAttribute('hidden') === null, 'se ha plegado');
    await page.locator('.tu-buscar input').fill(''); await page.screenshot({ path: path.join(OUT, '02-desplegado.png') });
    await page.locator('.tu-cab').click();
    assert(await page.locator('#temas-usados').getAttribute('hidden') === 'until-found', 'vuelve a plegarse');
  });
  await check('Móvil (390 px): nada se sale', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.tu-cab').click(); await page.waitForTimeout(200);
    assert(await page.evaluate(() => [...document.querySelectorAll('.tu-lista li, .tu-buscar, .tu-cab')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)));
    await page.locator('.tu-cab').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, '03-movil.png') });
  });

  const mainJs = path.join(SRV, 'main.js');
  fs.writeFileSync(mainJs, `const{app,BrowserWindow}=require('electron');app.whenReady().then(()=>{const w=new BrowserWindow({width:1280,height:860});w.loadURL('about:blank')});`);
  // el agente se cambia al de Chrome para que la web lo trate como un navegador
  const ea = await electron.launch({ executablePath: require(path.join(APP, 'node_modules/electron')), args: [mainJs, '--no-sandbox', '--user-data-dir=' + path.join(SRV, 'ud')] });
  const w = await ea.firstWindow(); CUR.page = w;
  const busca = txt => ea.evaluate(({ BrowserWindow }, t) => new Promise(res => { const c = BrowserWindow.getAllWindows()[0].webContents; c.on('found-in-page', (e, r) => { if (r.finalUpdate) res(r.matches); }); c.findInPage(t); }), txt);
  await check('Ctrl+F del navegador (buscador real de Chromium): encuentra un tema con el listado plegado y lo despliega en su sitio', async () => {
    await entrar(w, 'luigi64');
    assert(await w.locator('#temas-usados').getAttribute('hidden') === 'until-found');
    const n = await busca('Zafiro Únicum'); await w.waitForTimeout(700);
    assert(n === 1, 'coincidencias: ' + n);
    assert(await w.locator('#temas-usados').getAttribute('hidden') === null, 'no se ha desplegado');
    assert(await w.locator('.tu-cab').getAttribute('aria-expanded') === 'true', 'la cabecera no lo sabe');
    assert(await w.locator('.tu-lista li', { hasText: 'Zafiro' }).evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'no está a la vista');
    await w.screenshot({ path: path.join(OUT, '04-ctrl-f.png') });
  });
  await check('Donde el navegador no lo sabe hacer (o en la app de escritorio): Ctrl+F abre el listado con su buscador', async () => {
    await w.reload(); await w.locator('.tu-cab').waitFor({ timeout: 20000 }); await w.waitForTimeout(500);
    await w.keyboard.press('Control+f'); await w.waitForTimeout(300);
    assert(await w.evaluate(() => document.activeElement === document.querySelector('.tu-buscar input')), 'el buscador no tiene el foco');
    await w.keyboard.type('zafiro'); assert(await w.locator('.tu-lista li').count() === 1);
  });
  await ea.close(); CUR.page = page;

  await check('Al terminar el reto el listado desaparece; en los retos viejos tampoco sale', async () => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(URL0 + '#/retos/playlist/' + vie.id); await page.locator('.pl-hero h2', { hasText: vie.titulo }).waitFor();
    assert(await page.locator('.tu-box').count() === 0, 'sale en uno terminado');
    const r = JSON.parse(fs.readFileSync(RF)); r.playlists[act.id].inicio = madrid(-40); fs.writeFileSync(RF, JSON.stringify(r));
    await page.goto(URL0 + '#/retos/playlist/' + act.id); await page.reload(); await page.locator('.pl-hero h2', { hasText: act.titulo }).waitFor({ timeout: 20000 });
    assert(await page.locator('.tu-box').count() === 0, 'sigue saliendo al terminar los días');
  });
  await browser.close(); php.kill();
  console.log(results.join('\n')); if (errors.length) console.log('\nErrores en la página:\n' + [...new Set(errors)].join('\n'));
  const f = results.filter(r => r.startsWith('✘')).length; console.log(`\n${results.length - f}/${results.length} bien`);
  process.exit(f || errors.length ? 1 : 0);
})().catch(e => { console.error(e); php.kill(); process.exit(1); });
