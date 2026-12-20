// Switcherino Telegram — lee el grupo «Switcherino 2» con TU cuenta de Telegram (sin bots en el grupo)
// y manda a GameVault cada mensaje con un enlace de YouTube, para que vaya a la playlist en su día y con su autor.
//
// Primera vez (doble clic): pide el api_id/api_hash de my.telegram.org, tu número y el código que te llega
// a Telegram; busca el grupo, se copia a %LOCALAPPDATA%\SwitcherinoTelegram y se queda arrancando con Windows
// sin ventana. Las veces siguientes, al abrirlo con doble clic sale un menú (estado, desinstalar…).
//   SwitcherinoTelegram.exe --servicio   → el bucle sin ventana (lo usa el arranque de Windows)
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net'), http = require('http');
const readline = require('readline');
const { execFileSync, spawn } = require('child_process');
const { norm, tieneYoutube, aPayload, inicioHoyMadrid, horaMadrid, mandar } = require('./lib');

const VERSION = '1.1.0';
const NOMBRE = 'SwitcherinoTelegram';
const BASE = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local/share'), NOMBRE);
const CFG = path.join(BASE, 'config.json');
const LOG = path.join(BASE, 'registro.txt');
const EXE = path.join(BASE, NOMBRE + '.exe');
const VBS = path.join(BASE, 'arrancar-oculto.vbs');
const PUERTO = 47613;                       // también hace de «solo uno a la vez»
const CADA = 45 * 1000;                     // mirar el grupo cada 45 s
const LATIDO = 5 * 60 * 1000;               // decir «sigo aquí» a la web cada 5 min aunque no haya nada
const DATOS_WEB = ['C:\\xampp\\htdocs\\gamevault\\data', 'D:\\xampp\\htdocs\\gamevault\\data'];
const SERVIDORES = process.env.GV_TG_SERVIDORES !== undefined ? process.env.GV_TG_SERVIDORES.split(',').filter(Boolean) : ['http://localhost/gamevault/', 'http://127.0.0.1/gamevault/'];   // la web está en este mismo PC
const WIN = process.platform === 'win32';

fs.mkdirSync(BASE, { recursive: true });
const leerCfg = () => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch { return {}; } };
const guardarCfg = c => fs.writeFileSync(CFG, JSON.stringify(c, null, 2));
function log(...a) {
  const l = `[${horaMadrid()}] ${a.join(' ')}`;
  if (!SERVICIO) console.log(l);
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2e6) fs.renameSync(LOG, LOG + '.viejo');
    fs.appendFileSync(LOG, l + '\n');
  } catch {}
}
const SERVICIO = process.argv.includes('--servicio');

// ── La clave para hablar con la web: está en data/telegram.json del XAMPP de este mismo PC ──
const crypto = require('crypto');
function claveWeb(cfg) {
  const dirs = [cfg.datosWeb, ...DATOS_WEB].filter(Boolean);
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    const f = path.join(d, 'telegram.json');
    let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    if (!j.clave) { j.clave = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(f, JSON.stringify(j)); }
    cfg.datosWeb = d;
    return j.clave;
  }
  return cfg.clave || null;
}

// ── Telegram ──
let TG = null;
function cargarTelegram() {
  if (!TG) {
    TG = { ...require('telegram'), sessions: require('telegram/sessions'), Logger: require('telegram/extensions/Logger') };
  }
  return TG;
}
async function conectar(cfg, interactivo) {
  const { TelegramClient, sessions: { StringSession }, Logger: { Logger, LogLevel } } = cargarTelegram();
  const client = new TelegramClient(new StringSession(cfg.sesion || ''), Number(cfg.apiId), cfg.apiHash,
    { connectionRetries: 1e9, autoReconnect: true, retryDelay: 5000, baseLogger: new Logger(LogLevel.ERROR), deviceModel: 'Switcherino Telegram (PC)', appVersion: VERSION });
  if (interactivo) {
    await client.start({
      phoneNumber: async () => preguntar('Tu número de teléfono de Telegram (con el prefijo, p. ej. +34600123456): '),
      phoneCode: async () => preguntar('El código que te acaba de llegar a Telegram: '),
      password: async hint => preguntar(`Tu contraseña de la verificación en dos pasos${hint ? ` (pista: ${hint})` : ''}: `),
      onError: async e => { console.log('  ✘ ' + (e.errorMessage || e.message)); return false; },
    });
    cfg.sesion = client.session.save();
  } else {
    await client.connect();
    if (!(await client.checkAuthorization())) throw Object.assign(new Error('La sesión de Telegram ya no vale: abre el programa con doble clic y vuelve a entrar'), { sesion: true });
  }
  return client;
}
async function buscarGrupo(client, cfg) {
  const ds = await client.getDialogs({ limit: 400 });
  let d = cfg.chatId ? ds.find(x => String(x.id) === String(cfg.chatId)) : null;
  if (!d) d = ds.find(x => norm(x.title) === norm(cfg.chat || 'Switcherino 2'));
  if (!d) d = ds.find(x => norm(x.title).includes(norm(cfg.chat || 'Switcherino 2')));
  if (!d) return null;
  cfg.chatId = String(d.id); cfg.chatNombre = d.title;
  return d.entity;
}

// ── El bucle: mensajes nuevos (y editados hace poco) con YouTube → la web ──
async function servicio() {
  const cfg = leerCfg();
  if (!cfg.apiId || !cfg.sesion) { log('Sin configurar: abre el programa con doble clic.'); process.exit(1); }
  // solo uno a la vez; y la ventana de menú puede pedirle estado o que se cierre
  const srv = http.createServer((req, res) => {
    if (req.url === '/salir') { res.end('ok'); log('Cerrado desde el menú.'); setTimeout(() => process.exit(0), 200); return; }
    res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(ESTADO));
  });
  await new Promise((ok, mal) => { srv.once('error', mal); srv.listen(PUERTO, '127.0.0.1', ok); }).catch(() => { log('Ya hay otro funcionando.'); process.exit(0); });
  log(`Arrancado (v${VERSION}).`);
  let client = null, grupo = null, ultimoLatido = 0;
  const enviados = new Map(cfg.enviados || []);   // id → editDate ya mandado
  for (;;) {
    try {
      if (!client) { client = await conectar(cfg, false); grupo = null; }
      if (!grupo) {
        grupo = await buscarGrupo(client, cfg);
        if (!grupo) throw new Error(`No encuentro el grupo «${cfg.chat || 'Switcherino 2'}» en tus chats`);
        log(`Leyendo «${cfg.chatNombre}».`); guardarCfg(cfg);
      }
      const nuevos = [];
      // 1) lo nuevo desde el último mensaje visto (la primera vez, desde las 00:00 de hoy)
      const it = cfg.ultimoId ? client.iterMessages(grupo, { reverse: true, minId: cfg.ultimoId, limit: 3000 })
        : client.iterMessages(grupo, { reverse: true, offsetDate: inicioHoyMadrid(), limit: 3000 });
      let maxId = cfg.ultimoId || 0;
      for await (const m of it) { maxId = Math.max(maxId, m.id); if (m.message !== undefined || m.media) nuevos.push(m); }
      // 2) los últimos 40, por si alguien ha editado su mensaje para cambiar el enlace
      for (const m of await client.getMessages(grupo, { limit: 40 })) if (m.editDate && !nuevos.some(x => x.id === m.id)) nuevos.push(m);
      const lote = [];
      for (const m of nuevos) {
        if (!tieneYoutube(m)) continue;
        const marca = Number(m.editDate || 0);
        if (enviados.has(m.id) && enviados.get(m.id) >= marca) continue;
        let autor = m.sender; if (!autor) try { autor = await m.getSender(); } catch {}
        if (autor && autor.bot) continue;
        lote.push({ p: aPayload(m, autor), id: m.id, marca });
      }
      const ahora = Date.now();
      if (lote.length || ahora - ultimoLatido > LATIDO) {
        const clave = claveWeb(cfg);
        if (!clave) throw new Error('No encuentro la carpeta de datos de GameVault (C:\\xampp\\htdocs\\gamevault\\data)');
        const r = await mandar([cfg.servidor, ...SERVIDORES].filter((s, i, a) => s && a.indexOf(s) === i), clave, lote.map(x => x.p), { chat: cfg.chatNombre, version: VERSION });
        cfg.servidor = r.servidor; ultimoLatido = ahora;
        for (const x of lote) enviados.set(x.id, x.marca);
        for (const d of r.detalle || []) if (d.hecho !== 'ya') log(`${d.de} · día ${d.dia ?? '-'} · ${d.titulo || d.yt}: ${d.hecho}${d.motivo ? ' (' + d.motivo + ')' : ''}`);
        // tema repetido (en este evento o en uno anterior): se responde en el grupo a su mensaje, una sola vez
        const avisados = new Set(cfg.avisados || []);
        for (const d of r.detalle || []) {
          if (!d.aviso || !d.msg) continue;
          const marcaAviso = d.msg + ':' + d.yt;
          if (avisados.has(marcaAviso)) continue;
          try {
            await client.sendMessage(grupo, { message: d.aviso, replyTo: Number(d.msg) });
            avisados.add(marcaAviso);
            log(`Aviso de tema repetido a ${d.de}: día ${d.repetido?.dia} de «${d.repetido?.evento}»`);
          } catch (e) { log('✘ No se pudo avisar del tema repetido: ' + (e.errorMessage || e.message)); }
        }
        cfg.avisados = [...avisados].slice(-300);
        ESTADO.ultimoEnvio = new Date().toISOString();
      }
      cfg.ultimoId = maxId;
      cfg.enviados = [...enviados].slice(-500);
      guardarCfg(cfg);
      ESTADO.ok = true; ESTADO.error = null; ESTADO.ultimaVuelta = new Date().toISOString();
    } catch (e) {
      ESTADO.ok = false; ESTADO.error = e.message;
      log('✘ ' + (e.errorMessage || e.message));
      if (e.sesion) { await espera(30 * 60 * 1000); continue; }
      if (/AUTH_KEY|SESSION_REVOKED|USER_DEACTIVATED/.test(e.errorMessage || e.message)) { log('La sesión se ha cerrado desde Telegram: abre el programa con doble clic y vuelve a entrar.'); await espera(30 * 60 * 1000); }
      if (client && /No encuentro el grupo/.test(e.message) === false && /web|servidor|fetch|clave/i.test(e.message) === false) { try { await client.disconnect(); } catch {} client = null; }
      if (process.env.GV_TG_UNAVEZ) { srv.close(); return ESTADO; }
      await espera(60 * 1000);
      continue;
    }
    if (process.env.GV_TG_UNAVEZ) { srv.close(); return ESTADO; }
    await espera(CADA);
  }
}
const ESTADO = { version: VERSION, ok: null, error: null, ultimaVuelta: null, ultimoEnvio: null };
const espera = ms => new Promise(r => setTimeout(r, ms));

// ── Ventana (doble clic) ──
let RL = null;
const preguntar = q => new Promise(r => { RL = RL || readline.createInterface({ input: process.stdin, output: process.stdout }); RL.question(q, a => r(a.trim())); });
const pedirEstado = () => new Promise(r => {
  const req = http.get({ host: '127.0.0.1', port: PUERTO, path: '/estado', timeout: 1500 }, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { r(JSON.parse(b)); } catch { r(null); } }); });
  req.on('error', () => r(null)); req.on('timeout', () => { req.destroy(); r(null); });
});
const pararServicio = () => new Promise(r => { const q = http.get({ host: '127.0.0.1', port: PUERTO, path: '/salir', timeout: 1500 }, () => setTimeout(r, 800)); q.on('error', () => r()); q.on('timeout', () => { q.destroy(); r(); }); });

function instalar() {
  if (!WIN) return;
  const yo = process.execPath;
  if (path.resolve(yo).toLowerCase() !== path.resolve(EXE).toLowerCase()) fs.copyFileSync(yo, EXE);
  fs.writeFileSync(VBS, `Set s = CreateObject("WScript.Shell")\r\ns.Run """${EXE}"" --servicio", 0, False\r\n`);
  execFileSync('reg', ['add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', NOMBRE, '/t', 'REG_SZ', '/d', `wscript.exe "${VBS}"`, '/f'], { stdio: 'ignore' });
}
function arrancarOculto() {
  if (WIN) spawn('wscript.exe', [VBS], { detached: true, stdio: 'ignore' }).unref();
  else spawn(process.execPath, [...process.execArgv, ...(process.pkg ? [] : [process.argv[1]]), '--servicio'], { detached: true, stdio: 'ignore' }).unref();
}
function desinstalar() {
  if (WIN) { try { execFileSync('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', NOMBRE, '/f'], { stdio: 'ignore' }); } catch {} }
  for (const f of [CFG, VBS]) try { fs.unlinkSync(f); } catch {}
  // el .exe copiado no se puede borrar mientras está abierto: se borra al reiniciar con un pequeño truco
  if (WIN && fs.existsSync(EXE)) spawn('cmd.exe', ['/c', `ping -n 3 127.0.0.1 >nul & del /f /q "${EXE}" & del /f /q "${LOG}" & rmdir "${BASE}"`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

async function configurar(cfg) {
  console.log(`
 Para leer el grupo con tu cuenta, Telegram pide una «aplicación» tuya (gratis, 2 minutos):
   1. Entra en https://my.telegram.org con tu número (te llega un código a Telegram).
   2. «API development tools» → rellena App title «Switcherino» y Short name «switcherino» → Create.
   3. Copia aquí el «App api_id» (un número) y el «App api_hash» (letras y números).
 Nada de esto sale de tu PC: se guarda en ${BASE}
`);
  if (WIN) try { spawn('cmd.exe', ['/c', 'start', '', 'https://my.telegram.org/apps'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
  for (;;) { cfg.apiId = (await preguntar('api_id: ')).replace(/\D/g, ''); if (cfg.apiId) break; }
  for (;;) { cfg.apiHash = (await preguntar('api_hash: ')).replace(/[^a-f0-9]/gi, ''); if (cfg.apiHash.length === 32) break; console.log('  Son 32 letras y números; cópialo entero.'); }
  console.log('\n Ahora entra en tu Telegram (es como abrir Telegram en otro aparato):');
  const client = await conectar(cfg, true);
  const me = await client.getMe();
  console.log(`  ✔ Dentro como ${me.firstName || ''}${me.username ? ' (@' + me.username + ')' : ''}`);
  cfg.chat = cfg.chat || 'Switcherino 2';
  let g = await buscarGrupo(client, cfg);
  while (!g) {
    cfg.chat = await preguntar(`  No encuentro «${cfg.chat}». ¿Cómo se llama el grupo exactamente? `);
    g = await buscarGrupo(client, cfg);
  }
  console.log(`  ✔ Grupo: «${cfg.chatNombre}»`);
  const clave = claveWeb(cfg);
  console.log(clave ? `  ✔ Web: ${cfg.datosWeb}` : '  ! No encuentro C:\\xampp\\htdocs\\gamevault\\data; si GameVault está en otra carpeta, dímelo en el chat.');
  delete cfg.ultimoId;                       // empieza por lo de hoy
  guardarCfg(cfg);
  await client.disconnect();
}

async function ventana() {
  console.log(`\n  Switcherino Telegram ${VERSION} — los vídeos de YouTube del grupo, a la playlist de GameVault\n`);
  let cfg = leerCfg();
  if (!cfg.sesion) {
    await configurar(cfg);
    cfg = leerCfg();
    instalar(); arrancarOculto();
    console.log(`\n  ✔ Listo. Se queda funcionando sin ventana y arranca solo con Windows.
    Mira desde hoy a las 00:00 y cada 45 segundos. En GameVault → Retos → Playlist → «Telegram» ves lo que va metiendo.
    Puedes cerrar esta ventana.\n`);
    await preguntar('  Pulsa Intro para cerrar. ');
    process.exit(0);
  }
  for (;;) {
    const st = await pedirEstado();
    console.log(st ? `  Estado: funcionando${st.ok === false ? ` — último error: ${st.error}` : ''}${st.ultimoEnvio ? ` · último envío a la web: ${horaMadrid(new Date(st.ultimoEnvio))}` : ''}`
      : '  Estado: parado');
    console.log(`  Grupo: «${cfg.chatNombre || cfg.chat}»\n`);
    console.log('  1. Ver lo último que ha hecho');
    console.log(st ? '  2. Reiniciarlo' : '  2. Arrancarlo');
    console.log('  3. Volver a entrar en Telegram (otra cuenta o sesión cerrada)');
    console.log('  4. Desinstalar');
    console.log('  0. Salir\n');
    const o = await preguntar('  ¿Qué quieres hacer? ');
    if (o === '1') { try { console.log('\n' + fs.readFileSync(LOG, 'utf8').trim().split('\n').slice(-25).join('\n') + '\n'); } catch { console.log('\n  Aún no hay nada.\n'); } }
    else if (o === '2') { if (st) await pararServicio(); instalar(); arrancarOculto(); await espera(1500); console.log('\n  ✔ Arrancado.\n'); }
    else if (o === '3') { if (st) await pararServicio(); delete cfg.sesion; await configurar(cfg); instalar(); arrancarOculto(); console.log('\n  ✔ Listo.\n'); cfg = leerCfg(); }
    else if (o === '4') {
      if ((await preguntar('  ¿Seguro? Dejará de meter los temas del grupo en la web (s/n) ')).toLowerCase().startsWith('s')) {
        if (st) await pararServicio();
        desinstalar();
        console.log('\n  ✔ Desinstalado. La sesión de Telegram también se puede cerrar desde Telegram → Ajustes → Dispositivos.\n');
        await preguntar('  Pulsa Intro para cerrar. ');
        process.exit(0);
      }
    } else if (o === '0' || o === '') process.exit(0);
  }
}

function principal() {
  if (process.argv.includes('--probar')) {
    // comprobación del empaquetado: que Telegram carga
    const t = cargarTelegram(); console.log(typeof t.TelegramClient === 'function' && typeof t.sessions.StringSession === 'function' ? 'OK ' + VERSION : 'MAL', horaMadrid(), new Date(inicioHoyMadrid() * 1000).toISOString()); process.exit(0);
  }
  (SERVICIO ? servicio() : ventana()).catch(async e => {
    log('✘ ' + (e.errorMessage || e.message));
    if (!SERVICIO) { console.log('\n  Algo ha fallado: ' + (e.errorMessage || e.message)); await preguntar('  Pulsa Intro para cerrar. '); }
    process.exit(1);
  });
}
if (require.main === module) principal();
module.exports = { servicio, claveWeb, buscarGrupo, principal, _ponerTelegram: t => { TG = t; }, CFG };
