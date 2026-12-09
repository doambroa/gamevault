// Lo que no depende de Telegram ni de Windows (para poder probarlo): de mensaje a lo que entiende la web.
const YT = /(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// Texto del mensaje con las URLs de los enlaces escondidos («pincha aquí» → la URL) añadidas al final
function textoCompleto(m) {
  let t = String(m.message || '');
  for (const e of m.entities || []) if (e && e.className === 'MessageEntityTextUrl' && e.url) t += ' ' + e.url;
  // la vista previa solo si el texto no trae ya un enlace de YouTube (si no, sería el mismo vídeo contado dos veces)
  const wp = m.media && m.media.webpage;
  if (wp && wp.url && !YT.test(t)) t += ' ' + wp.url;
  return t.trim();
}
function tieneYoutube(m) { return YT.test(textoCompleto(m)); }

// Mensaje de gramjs (+ su autor) → { id, tgId, username, nombre, unix, editado, text }
function aPayload(m, autor) {
  const a = autor || m.sender || {};
  return {
    id: Number(m.id),
    tgId: String(m.senderId ?? a.id ?? ''),
    username: a.username || '',
    nombre: [a.firstName, a.lastName].filter(Boolean).join(' '),
    unix: Number(m.date),
    editado: Number(m.editDate || 0),
    text: textoCompleto(m),
  };
}

// Fecha y hora de Madrid sin depender de los idiomas instalados (el .exe trae pocos)
const FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function partesMadrid(d = new Date()) { const p = {}; for (const x of FMT.formatToParts(d)) p[x.type] = x.value; return p; }
const ymdMadrid = (d = new Date()) => { const p = partesMadrid(d); return `${p.year}-${p.month}-${p.day}`; };
const horaMadrid = (d = new Date()) => { const p = partesMadrid(d); return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`; };
// 00:00 de hoy en Madrid, en segundos
function inicioHoyMadrid(ahora = new Date()) {
  const ymd = ymdMadrid(ahora);
  for (const off of ['+01:00', '+02:00']) {
    const t = new Date(`${ymd}T00:00:00${off}`);
    if (ymdMadrid(t) === ymd && ymdMadrid(new Date(t - 1000)) !== ymd) return Math.floor(t / 1000);
  }
  return Math.floor(new Date(`${ymd}T00:00:00+01:00`) / 1000);
}

// Manda una tanda a la web; prueba las direcciones en orden y recuerda la que funcionó
async function mandar(servidores, clave, mensajes, extra = {}, fetchFn = fetch) {
  let ultimoError = null;
  for (const s of servidores) {
    try {
      const r = await fetchFn(s.replace(/\/?$/, '/') + 'api.php?action=tg_ingesta', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GV': '1', 'X-GV-Ingesta': clave },
        body: JSON.stringify({ mensajes, ...extra }), signal: AbortSignal.timeout(120000),
      });
      const j = await r.json().catch(() => null);
      if (r.status === 403) throw Object.assign(new Error('La web no acepta la clave (data/telegram.json)'), { clave: true });
      if (!r.ok || !j) throw new Error(`La web respondió ${r.status}`);
      return { servidor: s, ...j };
    } catch (e) { ultimoError = e; if (e.clave) throw e; }
  }
  throw ultimoError || new Error('Sin servidor');
}

module.exports = { norm, textoCompleto, tieneYoutube, aPayload, inicioHoyMadrid, ymdMadrid, horaMadrid, mandar };
