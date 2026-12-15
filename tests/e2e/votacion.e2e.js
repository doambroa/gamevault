// E2E de la votación del mejor tema de cada día y del recap en diapositivas.
//   GV_SEED=/ruta/datos node tests/e2e/votacion.e2e.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');

const APP = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'shots-votacion');
fs.mkdirSync(OUT, { recursive: true });
const SRV = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-vot-'));
const PORT = 9200 + Math.floor(Math.random() * 300);
const URL0 = `http://127.0.0.1:${PORT}/gamevault/`;
const results = [], errors = [];
let step = 0;
const CUR = {};
async function check(name, fn) {
  step++;
  try { await fn(); results.push(`✔ ${step}. ${name}`); }
  catch (e) { results.push(`✘ ${step}. ${name}\n     → ${e.message.split('\n')[0]}`); try { await CUR.page?.screenshot({ path: path.join(OUT, `FAIL-${step}.png`) }); } catch {} }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assert'); };

// ── Servidor de pruebas ──────────────────────────────────────────────────────
fs.cpSync(path.join(APP, 'dist/web'), path.join(SRV, 'gamevault'), { recursive: true });
const DATA = path.join(SRV, 'gamevault/data');
fs.mkdirSync(DATA, { recursive: true });
if (process.env.GV_SEED) for (const f of fs.readdirSync(process.env.GV_SEED)) fs.copyFileSync(path.join(process.env.GV_SEED, f), path.join(DATA, f));
fs.mkdirSync(path.join(SRV, 'creditos/data'), { recursive: true });
fs.writeFileSync(path.join(SRV, 'creditos/api.php'), '<?php // Créditos Finales (simulada)');
execFileSync('php', ['-r', `
$h = password_hash('prueba1', PASSWORD_DEFAULT);
$u = []; foreach (['soiber'=>'soiber','luigi64'=>'Luigi64','daisy86'=>'Daisy86','yoshi'=>'Yoshi','peach'=>'Peach'] as $k=>$d) $u[$k] = ['hash'=>$h,'display'=>$d,'created'=>'2026-10-31','public'=>false];
file_put_contents($argv[1].'/users.json', json_encode($u));`, path.join(SRV, 'creditos/data')]);

const madrid = (d = 0) => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
const ap = (yt, titulo) => ({ yt, url: 'https://youtu.be/' + yt, titulo, fecha: new Date().toISOString() });
// hoy es el día 3; el 4 aún no ha llegado
fs.writeFileSync(path.join(DATA, 'retos.json'), JSON.stringify({
  playlists: { inv: { id: 'inv', titulo: 'Invierno Festivo Switcherino', estacion: 'invierno', inicio: madrid(-2), estado: 'activo',
    intro: 'Una canción por día.', dias: Array.from({ length: 31 }, (_, i) => ({ t: `Frase del día ${i + 1}: hace frío y suena esto` })),
    aportes: {
      1: { soiber: ap('AAAAAAAAAA1', 'Snowpoint City'), luigi64: ap('LLLLLLLLLL1', 'Snowpeak'), daisy86: ap('DDDDDDDDDD1', 'Icecap'), '@toadsito': ap('TTTTTTTTTT1', 'Freezeflame Galaxy') },
      2: { soiber: ap('AAAAAAAAAA2', 'Downstream'), luigi64: ap('LLLLLLLLLL2', 'Peaceful Days'), yoshi: ap('YYYYYYYYYY2', 'Tender Glow') },
      3: { luigi64: ap('LLLLLLLLLL3', 'Snowdin Town'), daisy86: ap('DDDDDDDDDD3', 'Christmas on Dobuita') },
    } } },
  porras: {}, alias: {},
}));
const php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', SRV], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' } });
const retos = () => JSON.parse(fs.readFileSync(path.join(DATA, 'retos.json'), 'utf8'));

// API con sesión propia (cookie) para cada usuario
async function sesion(user) {
  let cookie = '';
  const f = async (action, body) => {
    const r = await fetch(URL0 + 'api.php?action=' + action, { method: body ? 'POST' : 'GET', headers: { 'X-GV': '1', 'Content-Type': 'application/json', Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, j: await r.json().catch(() => null) };
  };
  const l = await f('login', { user, pass: 'prueba1' });
  if (l.status !== 200) throw new Error('login ' + user + ' ' + l.status);
  return f;
}
const inv = async f => (await f('retos')).j.playlists.find(p => p.id === 'inv');

// YouTube de mentira: apunta lo que le pide el recap (preparar, sonar, volumen, parar…) en window.__yt
const YT_FALSO = () => {
  window.__yt = [];
  const ap = (...a) => window.__yt.push(a);
  window.YT = { Player: class {
    constructor(el, o) { this.v = 0; this.st = -1; this.id = null; this.muted = false; this.o = o; ap('nuevo');
      const f = document.createElement('iframe'); f.className = 'yt-falso'; (typeof el === 'string' ? document.getElementById(el) : el).replaceWith(f);
      setTimeout(() => o.events?.onReady?.({ target: this }), 50); }
    cueVideoById(id) { this.id = id; this.st = 5; ap('preparar', id); }
    loadVideoById(x) { const id = typeof x === 'object' ? x.videoId : x; this.id = id; this.st = 1; ap('cargar', id); if (typeof x === 'object' && x.startSeconds) ap('desde', x.startSeconds); this.o.events?.onStateChange?.({ data: 1 }); }
    playVideo() { this.st = 1; ap('sonar', this.id); this.o.events?.onStateChange?.({ data: 1 }); }
    pauseVideo() { this.st = 2; ap('pausa'); this.o.events?.onStateChange?.({ data: 2 }); }
    stopVideo() { this.st = 0; ap('parar'); }
    setVolume(v) { this.v = v; window.__vol = v; }
    getVolume() { return this.v; }
    getPlayerState() { return this.st; }
    getVideoData() { return { video_id: this.id }; }
    mute() { this.muted = true; ap('silencio'); }
    unMute() { this.muted = false; }
    destroy() { ap('fuera'); }
  } };
};
const yt = async page => page.evaluate(() => window.__yt.map(x => x.join(':')));

async function entrar(page, user) {
  await page.goto(URL0);
  await page.locator('.gv-gate').waitFor({ timeout: 20000 });
  await page.locator('.gv-gate input[autocomplete=username]').fill(user);
  await page.locator('.gv-gate input[type=password]').fill('prueba1');
  await page.locator('.gv-gate form button[type=submit]').click();
  try { await page.locator('h1.page-title').first().waitFor({ timeout: 8000 }); }
  catch { await page.locator('.ob-cuenta').click(); await page.locator('h1.page-title').first().waitFor({ timeout: 30000 }); }
  await page.evaluate(() => { try { localStorage.setItem('gv-aviso-tema', '9'); } catch {} });
}

(async () => {
  await new Promise(r => setTimeout(r, 800));
  const L = await sesion('luigi64'), D = await sesion('daisy86'), Y = await sesion('yoshi'), P = await sesion('peach'), A = await sesion('soiber');

  await check('API: votar el tema de otro funciona; el propio, un día que no ha llegado o un tema que no existe, no', async () => {
    let r = await L('pl_voto', { pid: 'inv', dia: 1, key: 'luigi64' }); assert(r.status === 400 && /propio/.test(r.j.error), 'propio: ' + JSON.stringify(r));
    r = await L('pl_voto', { pid: 'inv', dia: 4, key: 'soiber' }); assert(r.status === 400, 'día 4: ' + r.status);
    r = await L('pl_voto', { pid: 'inv', dia: 2, key: 'daisy86' }); assert(r.status === 400, 'no existe: ' + r.status);
    r = await L('pl_voto', { pid: 'inv', dia: 1, key: 'soiber' }); assert(r.status === 200, 'válido: ' + JSON.stringify(r.j));
    const v = await inv(L);
    assert(v.votacion.abierta && v.votacion.mios[1] === 'soiber', JSON.stringify(v.votacion));
    assert(!v.votos, 'los votos crudos no se mandan');
  });

  await check('API: mientras está abierta, nadie ve los votos de los demás (solo el administrador, el recap)', async () => {
    const v = await inv(D);
    assert(!v.recap, 'un usuario no debería ver el recap con la votación abierta');
    assert(Object.keys(v.votacion.mios).length === 0, 'no ve los votos de Luigi');
    assert(v.votacion.porDia[1] === 1, 'sí ve cuánta gente ha votado ese día');
    assert((await inv(A)).recap, 'el administrador sí lo ve');
  });

  await check('API: un apodo sin cuenta (@toadsito) se puede votar; cambiar y quitar el voto', async () => {
    let r = await D('pl_voto', { pid: 'inv', dia: 1, key: '@toadsito' }); assert(r.status === 200, JSON.stringify(r.j));
    r = await D('pl_voto', { pid: 'inv', dia: 1, key: 'soiber' }); assert(r.status === 200);
    assert((await inv(D)).votacion.mios[1] === 'soiber', 'cambiado');
    r = await D('pl_voto', { pid: 'inv', dia: 1, key: '' }); assert(r.status === 200);
    assert(!(await inv(D)).votacion.mios[1], 'quitado');
  });

  await check('Si alguien cambia su tema, los votos a ese tema se caen', async () => {
    await Y('pl_voto', { pid: 'inv', dia: 2, key: 'luigi64' });
    assert((await inv(Y)).votacion.mios[2] === 'luigi64');
    await L('reto_aporte', { pid: 'inv', dia: 2, url: 'https://youtu.be/LLLLLLLLLL9', titulo: 'Otro distinto' });
    assert(!(await inv(Y)).votacion.mios[2], 'el voto al tema viejo debería caerse');
  });

  // votos para un recap con ganador, empate y día sin votos
  await D('pl_voto', { pid: 'inv', dia: 1, key: 'soiber' });
  await Y('pl_voto', { pid: 'inv', dia: 1, key: 'soiber' });
  await P('pl_voto', { pid: 'inv', dia: 1, key: 'luigi64' });
  await D('pl_voto', { pid: 'inv', dia: 2, key: 'soiber' });
  await P('pl_voto', { pid: 'inv', dia: 2, key: 'yoshi' });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  let page = await ctx.newPage(); CUR.page = page;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|401|403|409|429|400|Failed to load resource|ytimg|youtube/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());

  await check('Web (Yoshi): aviso de votación abierta, «Votar» en los temas de los demás y no en el suyo', async () => {
    await entrar(page, 'yoshi');
    await page.goto(URL0 + '#/retos');
    await page.locator('.pl-voto-box').waitFor({ timeout: 20000 });
    const t = await page.locator('.pl-voto-box').innerText();
    assert(/Votación abierta/.test(t) && /Llevas 1 de 3/.test(t), t);
    const d2 = page.locator('#dia-2');
    assert(await d2.locator('.pl-tema', { hasText: 'Tender Glow' }).locator('.pl-votar').count() === 0, 'su propio tema no se puede votar');
    assert(await d2.locator('.pl-votar').count() === 2, 'los otros dos sí: ' + await d2.locator('.pl-votar').count());
    assert(await page.locator('#dia-4 .pl-votar').count() === 0, 'mañana no se vota');
    assert(/Falta tu voto/.test(await d2.locator('.pl-dia-voto').innerText()), 'el día 2 dice que falta su voto');
    assert(/Has votado/.test(await page.locator('#dia-1 .pl-dia-voto').innerText()), 'el día 1 dice que ya votó');
    assert(await page.locator('#dia-1 .pl-tema.votado', { hasText: 'Snowpoint' }).count() === 1, 'su voto del día 1 se ve marcado');
  });

  await check('Web (Yoshi): al votar se marca al instante como «Tu voto», se guarda, y se puede cambiar y quitar', async () => {
    const d3 = page.locator('#dia-3');
    const tema = d3.locator('.pl-tema', { hasText: 'Snowdin' });
    await tema.locator('.pl-votar').click();
    await tema.locator('.pl-votar.on').waitFor({ timeout: 3000 });
    assert(/Tu voto/.test(await tema.locator('.pl-votar').innerText()), 'dice «Tu voto»');
    assert(await tema.evaluate(e => e.classList.contains('votado')), 'la tarjeta se marca');
    assert(await tema.locator('.pl-voto-check').count() === 1, 'lleva la estrella');
    const [fondo, letra] = await tema.locator('.pl-votar').evaluate(b => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]);
    assert(fondo !== letra, 'con el ratón encima, «Tu voto» debe leerse (letra ' + letra + ' sobre ' + fondo + ')');
    await page.waitForTimeout(800);
    assert(retos().playlists.inv.votos.yoshi[3].k === 'luigi64', 'guardado en el servidor');
    await page.screenshot({ path: path.join(OUT, '01-votando.png') });
    await d3.locator('.pl-tema', { hasText: 'Dobuita' }).locator('.pl-votar').click();
    await page.waitForTimeout(800);
    assert(retos().playlists.inv.votos.yoshi[3].k === 'daisy86', 'cambiado a Dobuita');
    assert(await d3.locator('.pl-tema.votado').count() === 1, 'solo uno marcado por día');
    await d3.locator('.pl-tema', { hasText: 'Dobuita' }).locator('.pl-votar').click();
    await page.waitForTimeout(800);
    assert(!retos().playlists.inv.votos.yoshi[3], 'quitado');
    await page.reload(); await page.locator('#dia-1 .pl-tema.votado').waitFor({ timeout: 20000 });
    assert(await page.locator('#dia-3 .pl-tema.votado').count() === 0, 'tras recargar sigue quitado');
    assert(await page.locator('.pl-voto-box button', { hasText: 'recap' }).count() === 0, 'un usuario no ve el recap con la votación abierta');
  });

  await check('Admin: «Vista previa del recap» con la votación abierta; luego la cierra (no se cierra sola)', async () => {
    const c1 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
    page = await c1.newPage(); CUR.page = page;
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('dialog', d => d.accept());
    await entrar(page, 'soiber');
    await page.goto(URL0 + '#/retos');
    await page.locator('.pl-voto-box').waitFor({ timeout: 20000 });
    assert(await page.locator('.pl-voto-box button', { hasText: 'Vista previa del recap' }).count() === 1, 'vista previa');
    await page.locator('.pl-voto-box button', { hasText: 'Cerrar la votación' }).click();
    await page.locator('.pl-voto-box.cerrada').waitFor({ timeout: 10000 });
    assert(retos().playlists.inv.votacion.estado === 'cerrada', 'guardado como cerrada');
    assert(await page.locator('.pl-votar').count() === 0, 'ya no hay botones de votar');
    const r = await D('pl_voto', { pid: 'inv', dia: 3, key: 'luigi64' });
    assert(r.status === 400 && /cerrada/.test(r.j.error), 'no se puede votar cerrada: ' + JSON.stringify(r));
  });

  await check('Usuario con la votación cerrada: «Ver el recap» → portada con los números', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
    await c2.addInitScript(YT_FALSO);
    page = await c2.newPage(); CUR.page = page;
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('dialog', d => d.accept());
    await entrar(page, 'daisy86');
    await page.goto(URL0 + '#/retos');
    await page.locator('.pl-voto-box.cerrada').waitFor({ timeout: 20000 });
    await page.locator('.pl-voto-box button', { hasText: 'Ver el recap' }).click();
    await page.locator('.rc-portada').waitFor({ timeout: 5000 });
    const t = await page.locator('.rc-portada').innerText();
    assert(/Invierno Festivo Switcherino/.test(t) && /3\s*días/i.test(t) && /6\s*votos/i.test(t) && /4\s*personas/i.test(t), t.replace(/\n/g, ' | '));
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, '02-portada.png') });
  });

  await check('Recap día 1: primero suspense (ruleta con los temas del día) mientras el ganador se va cargando sin sonar', async () => {
    assert((await yt(page)).every(x => !/^(sonar|cargar)/.test(x)), 'en la portada no suena nada: ' + await yt(page));
    await page.keyboard.press('ArrowRight');
    await page.locator('.rc-ruleta').waitFor({ timeout: 3000 });
    assert(/Y el favorito del día es/i.test(await page.locator('.rc-ruleta').innerText()), 'texto de suspense');
    assert(await page.locator('.rc-gana').count() === 0, 'el ganador aún no se ve');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '03a-suspense.png') });
    const v = await yt(page);
    assert(v.includes('preparar:AAAAAAAAAA1') && !v.some(x => /^(sonar|cargar)/.test(x)), 'preparado pero sin sonar: ' + v);
    assert(await page.locator('.rc-mini.on').count() === 0, 'el reproductor pequeño aún no sale');
  });

  await check('Recap día 1: se para en el ganador, destello, y empieza a sonar su canción subiendo el volumen poco a poco', async () => {
    await page.locator('.rc-gana').waitFor({ timeout: 6000 });
    let v = await yt(page);
    assert(v.some(x => x === 'sonar:AAAAAAAAAA1' || x === 'cargar:AAAAAAAAAA1'), 'suena el ganador: ' + v);
    const vol0 = await page.evaluate(() => window.__vol);
    await page.waitForTimeout(2200);
    const vol1 = await page.evaluate(() => window.__vol);
    assert(vol0 < 40 && vol1 === 70, `el volumen sube poco a poco (${vol0} → ${vol1})`);
    assert(/Snowpoint City/.test(await page.locator('.rc-mini.on').innerText()), 'el reproductor pequeño dice qué suena');
  });

  await check('Recap día 1: el favorito, sus votos («3 de 4») y quién lo votó; el resto del día con sus votos', async () => {
    await page.waitForTimeout(300);
    const t = await page.locator('.rc-dia').innerText();
    assert(/Día\s*1/i.test(t) && /Frase del día 1/.test(t), 'día y frase: ' + t.slice(0, 120));
    assert(/Snowpoint City/.test(await page.locator('.rc-gana h2').innerText()), 'ganador');
    assert(/Lo puso\s*soiber/i.test(await page.locator('.rc-de').innerText()), 'quién lo puso');
    assert((await page.locator('.rc-votos-n').innerText()).trim() === '3', 'votos del ganador');
    assert(/de 4 ese día/.test(await page.locator('.rc-votos-t').innerText()), 'total del día');
    const vot = await page.locator('.rc-votantes li').allInnerTexts();
    assert(vot.length === 3 && ['Luigi64', 'Daisy86', 'Yoshi'].every(n => vot.some(v => v.includes(n))), 'votantes: ' + vot);
    const resto = await page.locator('.rc-resto li').allInnerTexts();
    assert(resto.length === 3 && resto.some(x => /Snowpeak[\s\S]*1$/.test(x.trim())), 'resto: ' + JSON.stringify(resto));
    await page.screenshot({ path: path.join(OUT, '03-dia1.png') });
  });

  await check('Recap día 2: al pasar, la canción anterior se apaga; pulsar la ruleta revela ya; empate y suena el primero; pausa', async () => {
    await page.evaluate(() => { window.__yt = []; });
    await page.locator('.rc-flecha[aria-label=Siguiente]').click();
    await page.locator('.rc-ruleta').waitFor({ timeout: 3000 });
    await page.waitForTimeout(900);
    let v = await yt(page);
    assert(v.includes('parar'), 'la del día 1 se apaga: ' + v);
    await page.locator('.rc-ruleta').click();
    await page.locator('.rc-gana').first().waitFor({ timeout: 1500 });
    assert(await page.locator('.rc-empate').count() === 1 && await page.locator('.rc-gana').count() === 2, 'empate a 1');
    await page.waitForFunction(() => window.__yt.some(x => /^(sonar|cargar)$/.test(x[0])), null, { timeout: 3000 });
    v = await yt(page);
    const suena = v.filter(x => /^(sonar|cargar):/.test(x)).pop();
    const primero = await page.locator('.rc-gana h2').first().innerText();
    assert(suena && ({ 'AAAAAAAAAA2': 'Downstream', 'YYYYYYYYYY2': 'Tender Glow' })[suena.split(':')[1]] === primero, `suena el primero del empate (${suena} / ${primero})`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, '04-empate.png') });
    await page.locator('.rc-thumb').first().click();
    assert((await yt(page)).includes('pausa'), 'pulsar la miniatura que suena la pausa');
    assert(await page.locator('.rc-mini-b[aria-label=Seguir]').count() === 1, 'el reproductor pequeño ofrece seguir');
    await page.locator('.rc-mini-b').click();
    assert((await yt(page)).filter(x => /^sonar/.test(x)).length >= 1, 'y sigue');
    await page.keyboard.press('m');
    assert((await yt(page)).includes('silencio') && await page.evaluate(() => localStorage.getItem('gv-recap-mudo')) === '1', 'M silencia y se recuerda');
    await page.keyboard.press('m');
  });

  await check('Recap día 3 sin votos, y final con quién más días ha ganado; Esc cierra', async () => {
    await page.evaluate(() => { window.__yt = []; });
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900);
    assert(/Nadie votó este día/.test(await page.locator('.rc-dia').innerText()), 'día sin votos');
    const v = await yt(page);
    assert(v.includes('parar') && !v.some(x => /^(preparar|sonar|cargar)/.test(x)), 'se apaga y no suena nada: ' + v);
    assert(await page.locator('.rc-mini.on').count() === 0, 'sin reproductor');
    await page.evaluate(() => { window.__yt = []; });
    await page.keyboard.press('ArrowRight'); await page.locator('.rc-campeon').waitFor(); await page.waitForTimeout(1500);
    assert(/soiber/.test(await page.locator('.rc-camp-yo h1').innerText()), 'campeón');
    assert(/2\s*días ganados/.test(await page.locator('.rc-camp-num').innerText()) && /4\s*votos en sus 2 temas/.test(await page.locator('.rc-camp-num').innerText()), await page.locator('.rc-camp-num').innerText());
    const sus = await page.locator('.rc-camp-temas li').allInnerTexts();
    assert(sus.length === 2 && /Snowpoint/.test(sus[0]) && /\b3\b/.test(sus[0]) && /Downstream/.test(sus[1]), 'sus temas ordenados: ' + JSON.stringify(sus));
    assert(await page.locator('.rc-camp-temas li').first().locator('.avatar, [class*=avatar]').count() >= 0, '');
    assert(await page.locator('.rc-flota').count() === 2, 'sus miniaturas flotando');
    const p1 = await page.locator('.rc-flota').first().evaluate(e => e.style.transform); await page.waitForTimeout(400);
    const p2 = await page.locator('.rc-flota').first().evaluate(e => e.style.transform);
    assert(p1 && p1 !== p2, 'las miniaturas se mueven: ' + p1 + ' → ' + p2);
    const vf = await yt(page);
    assert(vf.some(x => x === 'cargar:AAAAAAAAAA1' || x === 'sonar:AAAAAAAAAA1') && !vf.some(x => /AAAAAAAAAA2/.test(x)), 'suena su tema más votado (y solo ese): ' + vf);
    assert(/Suena su tema más votado/.test(await page.locator('.rc-camp-suena').innerText()), 'lo dice');
    assert(await page.locator('.rc-camp-temas li.suena').count() === 1, 'se marca el que suena');
    const pod = await page.locator('.rc-podio.mini li').allInnerTexts();
    assert(pod.length === 1 && /Yoshi/.test(pod[0]) && /1 día/.test(pod[0]), 'el resto: ' + JSON.stringify(pod));
    assert(await page.locator('.rc-punto').count() === 6, 'portada + 3 días + campeón + general');
    await page.screenshot({ path: path.join(OUT, '05-final.png') });
    await page.evaluate(() => { window.__yt = []; });
    await page.keyboard.press('ArrowRight'); await page.locator('.rc-general').waitFor(); await page.waitForTimeout(1200);
    const todas = await page.locator('.rc-gen-lista li').allInnerTexts();
    assert(todas.length === 9, 'todas las canciones: ' + todas.length);
    assert(/Snowpoint/.test(todas[0]) && /3\s*$/.test(todas[0].trim()), 'la primera, la más votada: ' + todas[0]);
    assert(/9 temas · 6 votos/.test(await page.locator('.rc-gen-h').innerText()), await page.locator('.rc-gen-h').innerText());
    assert(!(await yt(page)).includes('parar'), 'la música del campeón sigue en la clasificación general');
    await page.screenshot({ path: path.join(OUT, '05b-general.png') });
    await page.keyboard.press('ArrowRight');
    assert(await page.locator('.rc-general').count() === 1, 'no pasa del final');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    assert(await page.locator('.rc').count() === 0, 'Esc cierra');
  });

  await check('Pase automático: avanza solo (con su suspense) y cerrar apaga la música', async () => {
    await page.locator('.pl-voto-box button', { hasText: 'Ver el recap' }).click();
    await page.locator('.rc-portada').waitFor();
    await page.evaluate(() => { const o = window.setTimeout; window.setTimeout = (f, ms, ...a) => o(f, ms > 5000 ? 1500 : ms, ...a); });
    await page.keyboard.press(' ');
    await page.locator('.rc-ruleta').waitFor({ timeout: 5000 });
    await page.locator('.rc-gana').waitFor({ timeout: 6000 });
    await page.locator('.rc-empate').waitFor({ timeout: 10000 });
    assert(await page.locator('.rc-final').count() === 0, 'no debería haber saltado hasta el final');
    await page.keyboard.press(' ');
    await page.evaluate(() => { window.__yt = []; });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
    const v = await yt(page);
    assert(v.includes('fuera'), 'al cerrar se quita el reproductor: ' + v);
  });

  await check('Móvil (390 px): el recap cabe y se pasa deslizando', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true });
    await m.addInitScript(YT_FALSO);
    const mp = await m.newPage(); CUR.page = mp;
    mp.on('pageerror', e => errors.push('pageerror móvil: ' + e.message));
    await entrar(mp, 'luigi64');
    await mp.goto(URL0 + '#/retos');
    await mp.locator('.pl-voto-box.cerrada').waitFor({ timeout: 20000 });
    await mp.locator('.pl-voto-box button', { hasText: 'Ver el recap' }).click();
    await mp.locator('.rc-portada').waitFor();
    await mp.locator('.rc-empezar').click();
    await mp.locator('.rc-gana').waitFor({ timeout: 8000 }); await mp.waitForTimeout(2200);
    const ancho = await mp.evaluate(() => [...document.querySelectorAll('.rc-gana, .rc-video, .rc-dia-h')].every(e => e.getBoundingClientRect().right <= innerWidth + 1));
    assert(ancho, 'algo se sale de la pantalla');
    await mp.screenshot({ path: path.join(OUT, '06-movil.png') });
    // deslizar a la izquierda = siguiente
    await mp.evaluate(() => {
      const el = document.querySelector('.rc');
      const t = (type, x) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 })] }));
      t('touchstart', 300); t('touchend', 80);
    });
    await mp.locator('.rc-ruleta').click();
    await mp.waitForTimeout(500);
    assert(await mp.locator('.rc-empate').count() === 1, 'debería estar en el día 2');
    await mp.keyboard.press('End'); await mp.locator('.rc-general').waitFor(); await mp.waitForTimeout(1200);
    assert(await mp.evaluate(() => [...document.querySelectorAll('.rc-gen-lista li')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), 'la clasificación se sale');
    await mp.screenshot({ path: path.join(OUT, '06c-movil-general.png') });
    await mp.keyboard.press('ArrowLeft'); await mp.locator('.rc-campeon').waitFor(); await mp.waitForTimeout(1200);
    assert(await mp.evaluate(() => [...document.querySelectorAll('.rc-camp-temas li, .rc-camp-yo')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), 'el campeón se sale');
    await mp.screenshot({ path: path.join(OUT, '06b-movil-campeon.png') });
    await m.close(); CUR.page = page;
  });

  await check('Admin la vuelve a abrir: los votos siguen ahí y se puede votar otra vez', async () => {
    let r = await A('pl_votacion', { pid: 'inv', abierta: true }); assert(r.status === 200);
    r = await D('pl_voto', { pid: 'inv', dia: 3, key: 'luigi64' }); assert(r.status === 200, JSON.stringify(r.j));
    const v = await inv(Y); assert(v.votacion.abierta && v.votacion.mios[1] === 'soiber', 'votos de antes');
    r = await D('pl_votacion', { pid: 'inv', abierta: false }); assert(r.status === 403, 'solo el admin la cierra');
  });

  await check('Final con el campeón empatado en dos temas (3 votos cada uno): suenan trozos de cada uno, uno detrás de otro', async () => {
    await L('pl_voto', { pid: 'inv', dia: 2, key: 'soiber' });
    await Y('pl_voto', { pid: 'inv', dia: 2, key: 'soiber' });
    await A('pl_votacion', { pid: 'inv', abierta: false });
    const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
    await c3.addInitScript(YT_FALSO);
    await c3.addInitScript(() => { const o = window.setTimeout; window.setTimeout = (f, ms, ...a) => o(f, ms === 15000 ? 1500 : ms, ...a); });
    const p3 = await c3.newPage(); CUR.page = p3;
    p3.on('pageerror', e => errors.push('pageerror: ' + e.message));
    await entrar(p3, 'peach');
    await p3.goto(URL0 + '#/retos');
    await p3.locator('.pl-voto-box.cerrada').waitFor({ timeout: 20000 });
    await p3.locator('.pl-voto-box button', { hasText: 'Ver el recap' }).click();
    await p3.locator('.rc-portada').waitFor();
    await p3.keyboard.press('End');
    await p3.keyboard.press('ArrowLeft');
    await p3.locator('.rc-campeon').waitFor();
    assert(/Sus 2 temas más votados \(3 votos cada uno\), a trozos/.test(await p3.locator('.rc-camp-suena').innerText()), await p3.locator('.rc-camp-suena').innerText());
    await p3.waitForTimeout(5200);
    const v = await yt(p3);
    const cargas = v.filter(x => /^cargar:/.test(x));
    assert(cargas.includes('cargar:AAAAAAAAAA1') && cargas.includes('cargar:AAAAAAAAAA2') && cargas.length >= 3, 'trozos alternos: ' + cargas);
    const n = await p3.evaluate(() => window.__yt.filter(x => x[0] === 'cargar').length);
    await p3.keyboard.press('ArrowRight'); await p3.locator('.rc-general').waitFor(); await p3.waitForTimeout(3500);
    assert(await p3.evaluate(() => window.__yt.filter(x => x[0] === 'cargar').length) > n, 'en la clasificación general siguen cambiando los trozos');
    await p3.screenshot({ path: path.join(OUT, '07-trozos.png') });
    await c3.close();
  });

  await browser.close();
  php.kill();
  console.log(results.join('\n'));
  if (errors.length) console.log('\nErrores en la página:\n' + [...new Set(errors)].join('\n'));
  const fallos = results.filter(r => r.startsWith('✘')).length;
  console.log(`\n${results.length - fallos}/${results.length} bien`);
  process.exit(fallos || errors.length ? 1 : 0);
})().catch(e => { console.error(e); php.kill(); process.exit(1); });
