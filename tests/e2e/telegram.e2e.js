// E2E de Telegram en los retos: mensajes del grupo → temas de la playlist en su día y con su persona.
//   GV_SEED=/ruta/datos node tests/e2e/telegram.e2e.js
// Prueba lo que recibe la web (tg_ingesta), el programa del PC (herramientas/switcherino-telegram) con un
// Telegram de mentira, y la pantalla del administrador (estado, quién es quién, importar el historial).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { spawn, execFileSync } = require('child_process');

const APP = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'shots-telegram');
fs.mkdirSync(OUT, { recursive: true });
const SRV = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-tg-'));
const PORT = 8900 + Math.floor(Math.random() * 300);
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
$u = []; foreach (['soiber'=>'soiber','luigi64'=>'Luigi64','daisy86'=>'Daisy86','yoshi'=>'Yoshi'] as $k=>$d) $u[$k] = ['hash'=>$h,'display'=>$d,'created'=>'2026-10-31','public'=>false];
file_put_contents($argv[1].'/users.json', json_encode($u));`, path.join(SRV, 'creditos/data')]);

// fechas: la playlist empezó hace 2 días → hoy es el día 3
const madrid = (d = 0) => { const f = new Date(Date.now() + d * 864e5); return f.toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }); };
const unixDia = (d, h = 12) => Math.floor(new Date(madrid(d) + `T${String(h).padStart(2, '0')}:00:00+01:00`).getTime() / 1000);
const dias = Array.from({ length: 31 }, (_, i) => ({ t: `Frase del día ${i + 1}` }));
fs.writeFileSync(path.join(DATA, 'retos.json'), JSON.stringify({
  playlists: { inv: { id: 'inv', titulo: 'Invierno Festivo Switcherino', estacion: 'invierno', inicio: madrid(-2), estado: 'activo', dias,
    aportes: { 1: { soiber: { yt: 'AAAAAAAAAA1', url: 'https://youtu.be/AAAAAAAAAA1', titulo: 'Tema de Daniel', fecha: new Date(unixDia(-2) * 1000).toISOString() },
      '~wario': { yt: 'IIIIIIIIII1', url: 'https://youtu.be/IIIIIIIIII1', titulo: 'Tema de Wario', fecha: new Date(unixDia(-2) * 1000).toISOString() } } } },
    ver: { id: 'ver', titulo: 'Veranito del amor', estacion: 'verano', inicio: madrid(-500), estado: 'terminado', dias: Array.from({ length: 31 }, (_, i) => ({ t: `Frase del verano ${i + 1}` })),
      aportes: { 4: { '@peach_99': { yt: 'VVVVVVVVVV1', url: 'https://youtu.be/VVVVVVVVVV1', titulo: 'Gusty Garden Galaxy', fecha: '2024-07-04T12:00:00+02:00' } } } } },
  porras: {}, alias: { mariorojo: 'daisy86' },
}));
fs.writeFileSync(path.join(DATA, 'pending.json'), JSON.stringify({ ...(fs.existsSync(path.join(DATA, 'pending.json')) ? JSON.parse(fs.readFileSync(path.join(DATA, 'pending.json'))) : {}), '~wario': { display: 'Wario Konakona' } }));
const SECRET = 'clave-de-prueba-123';
fs.writeFileSync(path.join(DATA, 'telegram.json'), JSON.stringify({ clave: SECRET }));
const FALSO = path.join(SRV, 'yt-falso.json');
fs.writeFileSync(FALSO, JSON.stringify({ ZZZZZZZZZZ1: 'Zelda TOTK - Snowy Theme OST', TTTTTTTTTT1: 'Metroid Prime 4 - Official Trailer', YYYYYYYYYY1: 'Undertale - Snowdin Town', YYYYYYYYYY2: 'Celeste - Resurrections', XXXXXXXXXX1: 'Mario Galaxy - Freezeflame', OOOOOOOOOO1: "The Wind Waker HD OST 'Outset Island'", OOOOOOOOOO2: 'Outset Island - The Wind Waker OST', OOOOOOOOOO3: 'Outset Island 2 - The Wind Waker OST', WWWWWWWWWW1: 'Gusty  Garden Galaxy [Super Mario Galaxy OST]', NNNNNNNNNN1: 'Totally New Song' }));
const php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', SRV], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4', GV_YT_FALSO: FALSO } });
const retos = () => JSON.parse(fs.readFileSync(path.join(DATA, 'retos.json'), 'utf8'));
const aportes = dia => retos().playlists.inv.aportes[dia] || {};

let msgId = 100;
const tg = async (from, text, { unix = unixDia(0), secret = SECRET, edit = false, id } = {}) => {
  const m = { id: id || ++msgId, tgId: String(from.id), username: from.username || '', nombre: from.nombre, unix, editado: edit ? unixDia(0, 13) : 0, text };
  const r = await fetch(URL0 + 'api.php?action=tg_ingesta', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GV': '1', 'X-GV-Ingesta': secret },
    body: JSON.stringify({ mensajes: [m], chat: 'Switcherino 2', version: 'prueba' }) });
  return { status: r.status, j: await r.json().catch(() => null) };
};
const ANDRES = { id: 1001, username: 'luigi64', nombre: 'Luis' };
const MARIO = { id: 1002, username: 'MarioRojo', nombre: 'Mario' };
const LUIGI = { id: 1003, username: 'luigi_verde', nombre: 'Luigi' };
const WARIO = { id: 1004, nombre: 'Wario' };
const DANI = { id: 1005, username: 'soiber', nombre: 'Daniel' };

(async () => {
  await new Promise(r => setTimeout(r, 800));

  await check('Sin la clave buena, la web no acepta nada (403)', async () => {
    const r = await tg(ANDRES, 'https://youtu.be/ZZZZZZZZZZ1', { secret: 'otro' });
    assert(r.status === 403, 'status ' + r.status);
    assert(!aportes(3).luigi64, 'no debería haber entrado');
  });

  await check('Enlace del grupo → día de hoy (3), con su cuenta (@luigi64 = luigi64), título de YouTube y sin el comentario', async () => {
    const r = await tg(ANDRES, 'Para hoy, nieve en Hyrule ❄️ https://www.youtube.com/watch?v=ZZZZZZZZZZ1&t=10s');
    const a = aportes(3).luigi64;
    assert(a && a.yt === 'ZZZZZZZZZZ1', JSON.stringify(aportes(3)));
    assert(a.titulo === 'Zelda TOTK - Snowy Theme OST' && a.via === 'telegram', JSON.stringify(a));
    assert(!a.nota, 'sin comentario: ' + a.nota);
    assert(r.j?.cuenta?.puesto === 1, JSON.stringify(r.j));
  });

  await check('Apodo unido (@MarioRojo → daisy86); si dice «Día 2», va al día 2 y hoy no se toca', async () => {
    await tg(MARIO, 'Día 2: https://youtu.be/YYYYYYYYYY1 que se me pasó');
    assert(aportes(2).daisy86?.yt === 'YYYYYYYYYY1', JSON.stringify(aportes(2)));
    assert(!aportes(3).daisy86, 'hoy no se toca: ' + JSON.stringify(aportes(3)));
    assert(!aportes(2).daisy86.nota, 'sin comentario');
  });

  await check('Tres mensajes seguidos «Día 1», «Día 2», «Día 3» → cada uno a su día (aunque ya tuviera uno)', async () => {
    await tg(DANI, 'Día 1 https://youtu.be/ZZZZZZZZZZ1');
    await tg(DANI, 'DÍA 2 \nhttps://youtu.be/XXXXXXXXXX1');
    await tg(DANI, 'dia 3 - https://www.youtube.com/watch?v=YYYYYYYYYY1');
    assert(aportes(1).soiber?.yt === 'ZZZZZZZZZZ1' && aportes(2).soiber?.yt === 'XXXXXXXXXX1' && aportes(3).soiber?.yt === 'YYYYYYYYYY1',
      JSON.stringify([aportes(1).soiber?.yt, aportes(2).soiber?.yt, aportes(3).soiber?.yt]));
    await tg(DANI, 'Día 1 https://youtu.be/AAAAAAAAAA1');   // vuelve a dejar el día 1 como estaba para lo siguiente
    const r = retos(); delete r.playlists.inv.aportes[2].soiber; delete r.playlists.inv.aportes[3].soiber;
    fs.writeFileSync(path.join(DATA, 'retos.json'), JSON.stringify(r));
  });

  await check('«el día 25 sale…» no manda el tema a un día que no ha llegado: va a hoy', async () => {
    await tg(MARIO, 'el día 25 sale el DLC, pero hoy pongo https://youtu.be/XXXXXXXXXX1');
    assert(aportes(3).daisy86?.yt === 'XXXXXXXXXX1', JSON.stringify(aportes(3)));
  });

  await check('Los tráileres no cuentan', async () => {
    const r = await tg(LUIGI, 'brutal https://youtu.be/TTTTTTTTTT1');
    assert(!aportes(3)['@luigi_verde'], 'no debería');
    assert(r.j?.cuenta?.no === 1, JSON.stringify(r.j?.cuenta));
  });

  await check('Sin cuenta: sale con su @ de Telegram; con dos enlaces, solo el último y solo hoy', async () => {
    await tg(LUIGI, 'me pongo al día https://youtu.be/YYYYYYYYYY2 y el de hoy https://youtu.be/YYYYYYYYYY1');
    assert(aportes(3)['@luigi_verde']?.yt === 'YYYYYYYYYY1', JSON.stringify(aportes(3)));
    assert(!aportes(2)['@luigi_verde'] && !aportes(1)['@luigi_verde'], 'otros días no se tocan');
  });

  await check('El mismo vídeo dos veces en un mensaje (youtu.be y youtube.com, o su vista previa) solo va a hoy: el día 1 no se toca', async () => {
    const d1 = JSON.stringify(aportes(1).soiber);
    await tg(DANI, 'Mi tema https://youtu.be/YYYYYYYYYY2?si=abc https://www.youtube.com/watch?v=YYYYYYYYYY2');
    assert(aportes(3).soiber?.yt === 'YYYYYYYYYY2', JSON.stringify(aportes(3).soiber));
    assert(JSON.stringify(aportes(1).soiber) === d1, 'el día 1 ha cambiado: ' + JSON.stringify(aportes(1).soiber));
    assert(!aportes(2).soiber, 'el día 2 ha cambiado');
  });

  await check('Un mensaje que no es de hoy solo rellena su día si estaba vacío; si ya tenía tema, no lo toca', async () => {
    await tg(DANI, 'https://youtu.be/XXXXXXXXXX1', { unix: unixDia(-2, 18) });
    assert(aportes(1).soiber?.yt === 'AAAAAAAAAA1', 'el día 1 tenía tema y ha cambiado');
    await tg(DANI, 'https://youtu.be/XXXXXXXXXX1', { unix: unixDia(-1, 18) });
    assert(aportes(2).soiber?.yt === 'XXXXXXXXXX1', 'el día 2 estaba vacío y debería rellenarse');
    await tg(DANI, 'otro https://youtu.be/ZZZZZZZZZZ1', { unix: unixDia(-1, 19) });
    assert(aportes(2).soiber?.yt === 'XXXXXXXXXX1', 'y una vez puesto, ya no se toca');
  });

  await check('Si manda otro para el mismo día, vale el último; un mensaje editado también cuenta', async () => {
    await tg(ANDRES, 'mejor este https://youtu.be/YYYYYYYYYY2');
    assert(aportes(3).luigi64.yt === 'YYYYYYYYYY2', JSON.stringify(aportes(3).luigi64));
    await tg(ANDRES, 'corrijo https://youtu.be/XXXXXXXXXX1', { edit: true, id: 500 });
    assert(aportes(3).luigi64.yt === 'XXXXXXXXXX1', JSON.stringify(aportes(3).luigi64));
  });

  await check('Un mensaje viejo no pisa uno más nuevo; el mismo enlace dos veces no duplica', async () => {
    await tg(ANDRES, 'https://youtu.be/ZZZZZZZZZZ1', { unix: unixDia(0, 1) });
    assert(aportes(3).luigi64.yt === 'XXXXXXXXXX1', 'se ha pisado');
    const n = Object.keys(aportes(3)).length;
    await tg(ANDRES, 'https://youtu.be/XXXXXXXXXX1');
    assert(Object.keys(aportes(3)).length === n, 'duplicado');
  });

  await check('Wario (sin @) pone el mismo vídeo que el admin le metió a mano el día 1 → se aprende que es ~wario', async () => {
    await tg(WARIO, 'https://youtu.be/IIIIIIIIII1', { unix: unixDia(-2) });
    assert(!aportes(1)['@Wario'], 'no debe duplicarse');
    await tg(WARIO, 'hoy https://youtu.be/YYYYYYYYYY1');
    assert(aportes(3)['~wario']?.yt === 'YYYYYYYYYY1', JSON.stringify(Object.keys(aportes(3))));
  });

  await check('Antes de empezar o fuera de fecha no entra', async () => {
    await tg(DANI, 'https://youtu.be/ZZZZZZZZZZ1', { unix: unixDia(-5) });
    for (const d of [1, 2, 3]) assert(aportes(d).soiber?.yt !== 'ZZZZZZZZZZ1', 'día ' + d);
  });


  // ── El programa del PC, con un Telegram de mentira ───────────────────────────
  const LAD = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-tgpc-'));
  process.env.LOCALAPPDATA = LAD;
  process.env.GV_TG_UNAVEZ = '1';
  process.env.GV_TG_SERVIDORES = '';   // en las pruebas, nunca las direcciones de casa
  const prog = require(path.join(APP, 'herramientas/switcherino-telegram/index.js'));
  const PEACH = { id: 2001, username: 'peach_99', firstName: 'Peach' };
  const grupo = { id: -100555, title: 'Switcherino 2' };
  const MSGS = [
    { id: 900, date: unixDia(-1, 20), message: 'de ayer https://youtu.be/ZZZZZZZZZZ1', sender: PEACH, senderId: 2001 },   // de antes de hoy: no
    { id: 901, date: unixDia(0, 0) + 60, message: 'jajaja qué frío', sender: PEACH, senderId: 2001 },
    { id: 902, date: unixDia(0, 0) + 120, message: 'pa hoy ', entities: [{ className: 'MessageEntityTextUrl', url: 'https://www.youtube.com/watch?v=XXXXXXXXXX1' }], sender: PEACH, senderId: 2001 },
    { id: 903, date: unixDia(0, 0) + 180, message: 'https://youtu.be/YYYYYYYYYY1', sender: { id: 9, username: 'algun_bot', bot: true }, senderId: 9 },
  ];
  let llamadas = 0;
  const ENVIADOS = [];
  const falso = {
    TelegramClient: class { constructor() { this.session = { save: () => 'S' }; } async connect() {} async checkAuthorization() { return true; } async disconnect() {}
      async getDialogs() { llamadas++; return [{ id: 1, title: 'Familia', entity: {} }, { id: grupo.id, title: grupo.title, entity: grupo }]; }
      iterMessages(ent, o) { assert(ent === grupo, 'grupo'); const l = MSGS.filter(m => o.minId ? m.id > o.minId : m.date >= o.offsetDate).sort((a, b) => a.id - b.id); return (async function* () { yield* l; })(); }
      async getMessages() { return [...MSGS].sort((a, b) => b.id - a.id).slice(0, 40); }
      async sendMessage(ent, o) { assert(ent === grupo, 'responde en el grupo'); ENVIADOS.push(o); } },
    sessions: { StringSession: class { constructor() {} } },
    Logger: { Logger: class {}, LogLevel: { ERROR: 'error' } },
  };
  prog._ponerTelegram(falso);
  const cfgPc = () => JSON.parse(fs.readFileSync(prog.CFG, 'utf8'));
  fs.writeFileSync(prog.CFG, JSON.stringify({ apiId: '1', apiHash: 'x'.repeat(32), sesion: 'S', chat: 'Switcherino 2', datosWeb: DATA, servidor: URL0 }));

  await check('Programa del PC: encuentra el grupo, manda lo de hoy (enlace escondido incluido) y no lo de ayer ni el de bots', async () => {
    const st = await prog.servicio();
    assert(st.ok, 'error: ' + st.error);
    assert(aportes(3)['@peach_99']?.yt === 'XXXXXXXXXX1', JSON.stringify(Object.keys(aportes(3))));
    assert(!aportes(3)['@peach_99'].nota, 'sin comentario');
    assert(!aportes(2)['@peach_99'], 'el de ayer no (solo desde hoy)');
    assert(!Object.keys(aportes(3)).some(k => /bot/.test(k)), 'bots no');
    const c = cfgPc();
    assert(c.ultimoId === 903 && c.chatNombre === 'Switcherino 2', JSON.stringify({ u: c.ultimoId, n: c.chatNombre }));
    const t = JSON.parse(fs.readFileSync(path.join(DATA, 'telegram.json'), 'utf8'));
    assert(t.programa?.chat === 'Switcherino 2' && t.programa.version === '1.1.0', JSON.stringify(t.programa));
  });

  await check('Programa del PC: la vuelta siguiente solo manda lo nuevo, y un mensaje editado vuelve a mandarse', async () => {
    const antes = fs.readFileSync(path.join(DATA, 'telegram-log.json'), 'utf8').length;
    MSGS.push({ id: 904, date: unixDia(0, 0) + 240, message: 'día 2 https://youtu.be/YYYYYYYYYY2', media: { webpage: { url: 'https://www.youtube.com/watch?v=YYYYYYYYYY2' } }, sender: PEACH, senderId: 2001 });
    MSGS[2] = { ...MSGS[2], editDate: unixDia(0, 0) + 300, message: 'cambio', entities: [{ className: 'MessageEntityTextUrl', url: 'https://youtu.be/ZZZZZZZZZZ1' }] };
    const st = await prog.servicio();
    assert(st.ok, 'error: ' + st.error);
    assert(aportes(2)['@peach_99']?.yt === 'YYYYYYYYYY2', '«día 2» lleva al día 2 (y la vista previa no lo duplica)');
    assert(aportes(3)['@peach_99']?.yt === 'ZZZZZZZZZZ1', 'editado (lo último): ' + aportes(3)['@peach_99']?.yt);
    const log = JSON.parse(fs.readFileSync(path.join(DATA, 'telegram-log.json'), 'utf8'));
    assert(log.filter(l => l.yt === 'XXXXXXXXXX1' && /peach/i.test(l.de)).length === 1, 'el 902 original no se repite');
    assert(cfgPc().ultimoId === 904, 'ultimoId');
    assert(antes > 0);
  });

  await check('Programa del PC: si la web no responde, no pierde nada (lo manda en la vuelta siguiente)', async () => {
    MSGS.push({ id: 905, date: unixDia(0, 0) + 400, message: 'https://youtu.be/IIIIIIIIII1', sender: { id: 2002, firstName: 'Toad' }, senderId: 2002 });
    const c = cfgPc(); c.servidor = 'http://127.0.0.1:1/'; c.datosWeb = DATA; fs.writeFileSync(prog.CFG, JSON.stringify(c));
    const prev = process.env.GV_SOLO; // las direcciones de casa (localhost) no existen aquí: fallan igual
    let st = await prog.servicio();
    assert(!st.ok, 'debería fallar');
    assert(cfgPc().ultimoId === 904, 'no avanza si no se ha mandado: ' + cfgPc().ultimoId);
    const c2 = cfgPc(); c2.servidor = URL0; fs.writeFileSync(prog.CFG, JSON.stringify(c2));
    st = await prog.servicio();
    assert(st.ok && aportes(3)['@Toad']?.yt === 'IIIIIIIIII1', JSON.stringify(Object.keys(aportes(3))));
    void prev;
  });

  await check('Tema ya usado en un evento anterior (mismo vídeo o mismo título): la web devuelve el aviso con día, evento y sensación', async () => {
    const KOOPA = { id: 1010, username: 'koopa_x', nombre: 'Koopa' };
    let r = await tg(KOOPA, 'https://youtu.be/VVVVVVVVVV1', { id: 800 });
    const d = r.j.detalle.find(x => x.yt === 'VVVVVVVVVV1');
    assert(d && d.aviso === 'El tema que acabas de proponer ya ha sido utilizado en el día "4" del evento "Veranito del amor" para la sensación "Frase del verano 4"', JSON.stringify(d));
    assert(d.msg === 800, 'lleva el mensaje al que responder: ' + d.msg);
    r = await tg({ id: 1011, username: 'bowser_x', nombre: 'Bowser' }, 'https://youtu.be/WWWWWWWWWW1');
    assert(/día "4" del evento "Veranito del amor"/.test(r.j.detalle[0]?.aviso || ''), 'mismo título, otro vídeo: ' + JSON.stringify(r.j.detalle[0]));
    r = await tg(DANI, 'https://youtu.be/NNNNNNNNNN1');
    assert(r.j.detalle[0] && !r.j.detalle[0].aviso, 'un tema nuevo no avisa');
    r = await tg(DANI, 'https://youtu.be/NNNNNNNNNN1');
    assert(!r.j.detalle[0]?.aviso, 'reenviar el suyo propio no cuenta como repetido');
    r = await tg(DANI, 'https://youtu.be/AAAAAAAAAA1');
    assert(/día "1" del evento "Invierno Festivo Switcherino" para la sensación "Frase del día 1"/.test(r.j.detalle[0]?.aviso || ''), 'también dentro de este evento: ' + JSON.stringify(r.j.detalle[0]));
  });

  await check('Mismo tema con otro vídeo y las palabras en otro orden («HD OST» suelto incluido): avisa; si cambia un número, no', async () => {
    let r = await tg({ id: 1020, username: 'toad_a', nombre: 'Toad' }, 'https://youtu.be/OOOOOOOOOO1');
    assert(r.j.detalle[0] && !r.j.detalle[0].aviso, 'el primero no avisa: ' + JSON.stringify(r.j.detalle[0]));
    r = await tg({ id: 1021, username: 'toad_b', nombre: 'Toad B' }, 'https://youtu.be/OOOOOOOOOO2');
    assert(/ya ha sido utilizado en el día "3"/.test(r.j.detalle[0]?.aviso || ''), JSON.stringify(r.j.detalle[0]));
    r = await tg({ id: 1022, username: 'toad_c', nombre: 'Toad C' }, 'https://youtu.be/OOOOOOOOOO3');
    assert(r.j.detalle[0] && !r.j.detalle[0].aviso, 'con otro número no es el mismo');
  });

  await check('Títulos: romanos = números y «The Legend of Zelda» = «Zelda», sin confundir «Mega Man X» con el 10', async () => {
    const src = fs.readFileSync(path.join(APP, 'web/api.php'), 'utf8').match(/^function tituloPalabras\b[\s\S]*?^}\n/m)[0];
    const pares = [["Final Fantasy VII - Aerith's Theme", "Final Fantasy 7 - Aerith's Theme", true], ['Final Fantasy X - Besaid', 'Besaid (Final Fantasy 10 OST)', true],
      ['Snowpeak - Zelda Twilight Princess', 'Snowpeak - The Legend of Zelda: Twilight Princess OST', true], ['Mega Man X - Title', 'Mega Man 10 - Title', false],
      ['Final Fantasy VII - Main Theme', 'Final Fantasy VIII - Main Theme', false], ['Legend of Mana - Domina', 'Mana - Domina', false]];
    const r = JSON.parse(execFileSync('php', ['-r', src + 'echo json_encode(array_map(function ($p) { $x = tituloPalabras($p[0]); return $x !== "" && $x === tituloPalabras($p[1]); }, json_decode($argv[1], true)));', JSON.stringify(pares)]).toString());
    pares.forEach((p, i) => assert(r[i] === p[2], p[0] + ' / ' + p[1] + ' → ' + r[i]));
  });

  await check('Programa del PC: responde en el grupo al mensaje del tema repetido, una sola vez', async () => {
    MSGS.push({ id: 907, date: unixDia(0, 0) + 600, message: 'este https://youtu.be/VVVVVVVVVV1', sender: PEACH, senderId: 2001 });
    const c = cfgPc(); c.servidor = URL0; fs.writeFileSync(prog.CFG, JSON.stringify(c));
    let st = await prog.servicio();
    assert(st.ok, st.error);
    const a907 = ENVIADOS.filter(x => x.replyTo === 907);
    assert(a907.length === 1 && /ya ha sido utilizado en el día "4" del evento "Veranito del amor" para la sensación "Frase del verano 4"/.test(a907[0].message), JSON.stringify(ENVIADOS));
    const n = ENVIADOS.length;
    MSGS[MSGS.length - 1] = { ...MSGS[MSGS.length - 1], editDate: unixDia(0, 0) + 700 };   // lo edita: se vuelve a mandar a la web, pero no se repite el aviso
    st = await prog.servicio();
    assert(ENVIADOS.length === n, 'aviso repetido: ' + JSON.stringify(ENVIADOS.slice(n)));
  });

  // ── La web del administrador ──────────────────────────────────────────────────
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const page = await ctx.newPage(); CUR.page = page;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|401|403|409|429|400|Failed to load resource|ytimg/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());

  await check('Admin: «Telegram» en la playlist muestra que el programa del PC está leyendo, los últimos enlaces y quién es quién', async () => {
    await page.goto(URL0);
    await page.locator('.gv-gate').waitFor({ timeout: 20000 });
    await page.locator('.gv-gate input[autocomplete=username]').fill('soiber');
    await page.locator('.gv-gate input[type=password]').fill('prueba1');
    await page.locator('.gv-gate form button[type=submit]').click();
    try { await page.locator('h1.page-title').first().waitFor({ timeout: 8000 }); }
    catch { await page.locator('.ob-cuenta').click(); await page.locator('h1.page-title').first().waitFor({ timeout: 30000 }); }
    await page.goto(URL0 + '#/retos');
    await page.locator('.pl-dia').first().waitFor({ timeout: 20000 });
    const orden = await page.evaluate(() => [...document.querySelectorAll('.pl-dia')].map(d => Number(d.id.slice(4))));
    assert(orden.slice(0, 3).join() === '1,2,3', 'los días deben ir en su orden (1, 2, 3…): ' + orden.join());
    assert(await page.locator('.pl-via').count() > 0, 'falta la etiqueta Telegram en los temas');
    for (const w of [1440, 1100, 860, 390]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300);
      const fuera = await page.evaluate(() => [...document.querySelectorAll('.pl-via')].filter(v => { const c = v.closest('.pl-tema').getBoundingClientRect(), r = v.getBoundingClientRect(); return r.right > c.right + 0.5 || r.bottom > c.bottom + 0.5; }).length);
      if (w === 1100) await page.screenshot({ path: path.join(OUT, '00-tarjetas.png') });
      assert(fuera === 0, `con ${w}px, ${fuera} etiquetas «Telegram» se salen de la tarjeta`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Telegram' }).click();
    await page.locator('.tg-estado').waitFor({ timeout: 20000 });
    const t = await page.locator('.tg').innerText();
    assert(/está leyendo/.test(t) && /Switcherino 2/.test(t), t.slice(0, 300));
    assert(/Parece un tráiler/.test(t), 'el log debería contar el tráiler');
    assert(await page.locator('.tg .rt-alias-row').count() >= 4, 'gente');
    await page.screenshot({ path: path.join(OUT, '01-telegram.png') });
  });

  await check('Admin: unir @luigi_verde a «Yoshi» pasa sus temas a su cuenta', async () => {
    const row = page.locator('.tg .rt-alias-row', { hasText: '@luigi_verde' });
    await row.locator('select').selectOption('yoshi');
    await page.waitForTimeout(1500);
    assert(aportes(3).yoshi?.yt === 'YYYYYYYYYY1' && !aportes(3)['@luigi_verde'], JSON.stringify(Object.keys(aportes(3))));
    await tg(LUIGI, 'https://youtu.be/ZZZZZZZZZZ1');
    assert(aportes(3).yoshi?.yt === 'ZZZZZZZZZZ1', 'los siguientes van ya a su cuenta');
  });

  await check('Admin: importar el result.json de Telegram Desktop mete lo de antes sin duplicar', async () => {
    const exp = { name: 'Switcherino 2', type: 'private_supergroup', id: 555, messages: [
      { id: 1, type: 'service', date: madrid(-2) + 'T09:00:00', date_unixtime: String(unixDia(-2, 9)), actor: 'Daniel', action: 'pin_message' },
      { id: 2, type: 'message', date: '', date_unixtime: String(unixDia(-2, 10)), from: 'Luis', from_id: 'user1001', text: ['El primero! ', { type: 'link', text: 'https://youtu.be/YYYYYYYYYY2' }] },
      { id: 3, type: 'message', date: '', date_unixtime: String(unixDia(-1, 10)), from: 'Luis', from_id: 'user1001', text: [{ type: 'text_link', text: 'este', href: 'https://www.youtube.com/watch?v=ZZZZZZZZZZ1' }] },
      { id: 4, type: 'message', date: '', date_unixtime: String(unixDia(-1, 11)), from: 'Daniel', from_id: 'user1005', text: 'jajaja' },
      { id: 5, type: 'message', date: '', date_unixtime: String(unixDia(-2, 11)), from: 'Wario', from_id: 'user1004', text: 'https://youtu.be/IIIIIIIIII1' },
    ] };
    const f = path.join(SRV, 'result.json'); fs.writeFileSync(f, JSON.stringify(exp));
    await page.locator('.tg input[type=file]').setInputFiles(f);
    await page.locator('.tg-imp').waitFor({ timeout: 20000 });
    const t = await page.locator('.tg-imp').innerText();
    assert(/3 mensajes con enlace/.test(t) && /2 puestos/.test(t) && /1 ya estaban/.test(t), t);
    assert(aportes(1).luigi64?.yt === 'YYYYYYYYYY2' && aportes(2).luigi64?.yt === 'ZZZZZZZZZZ1', JSON.stringify([aportes(1).luigi64, aportes(2).luigi64]));
    assert(Object.keys(aportes(1)).filter(k => /wario/i.test(k)).length === 1, 'Wario duplicado');
    assert(fs.existsSync(path.join(DATA, 'retos.json.antes-telegram')), 'copia de seguridad');
    await page.screenshot({ path: path.join(OUT, '02-importado.png') });
    // otra vez lo mismo: nada nuevo
    const f2 = path.join(SRV, 'result2.json'); fs.copyFileSync(f, f2);
    await page.locator('.tg input[type=file]').setInputFiles(f2);
    await page.waitForFunction(() => /0 puestos/.test(document.querySelector('.tg-imp')?.innerText || ''), null, { timeout: 60000 }).catch(async e => { throw new Error('2ª vez: ' + await page.locator('.tg-imp, .tg-err').allInnerTexts().then(t => t.join(' / '))); });
  });

  await check('Usuario normal: no puede ver ni tocar lo de Telegram', async () => {
    const r = await page.evaluate(async () => {
      await fetch('api.php?action=logout', { method: 'POST', headers: { 'X-GV': '1' } });
      const l = await fetch('api.php?action=login', { method: 'POST', headers: { 'X-GV': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ user: 'luigi64', pass: 'prueba1' }) });
      const a = await fetch('api.php?action=tg_estado', { headers: { 'X-GV': '1' } });
      const b = await fetch('api.php?action=tg_importar', { method: 'POST', headers: { 'X-GV': '1', 'Content-Type': 'application/json' }, body: '{"mensajes":[]}' });
      return [l.status, a.status, b.status];
    });
    assert(r[0] === 200 && r[1] === 403 && r[2] === 403, JSON.stringify(r));
    assert(fs.readFileSync(path.join(DATA, '.htaccess'), 'utf8').includes('denied'), 'data/ debe estar cerrada al navegador (ahí va el token)');
  });

  await browser.close();
  php.kill();
  console.log(results.join('\n'));
  if (errors.length) console.log('\nErrores en la página:\n' + [...new Set(errors)].join('\n'));
  const fallos = results.filter(r => r.startsWith('✘')).length;
  console.log(`\n${results.length - fallos}/${results.length} bien`);
  process.exit(fallos || errors.length ? 1 : 0);
})().catch(e => { console.error(e); php.kill(); process.exit(1); });
