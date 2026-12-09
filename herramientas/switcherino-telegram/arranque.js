// Punto de entrada del .exe: si algo revienta, que se vea (la ventana no se cierra) y quede apuntado
// en «SwitcherinoTelegram-error.txt» junto al .exe, en vez de abrirse y cerrarse sin decir nada.
const fs = require('fs'), path = require('path');
function apuntar(e) {
  const txt = `[${new Date().toISOString()}] ${process.version} ${process.platform} argv=${JSON.stringify(process.argv.slice(2))}\n${(e && e.stack) || e}\n\n`;
  for (const d of [path.dirname(process.execPath), process.env.TEMP || '.']) { try { fs.appendFileSync(path.join(d, 'SwitcherinoTelegram-error.txt'), txt); break; } catch {} }
  return txt;
}
function parar(e) {
  const t = apuntar(e);
  if (process.argv.includes('--servicio')) process.exit(1);
  try { console.log('\n  Algo ha fallado al arrancar:\n\n' + t + '\n  (Está apuntado en SwitcherinoTelegram-error.txt, junto al programa.)\n'); } catch {}
  try { require('child_process').spawnSync(process.platform === 'win32' ? 'cmd.exe' : 'sh', process.platform === 'win32' ? ['/c', 'pause'] : ['-c', 'read x'], { stdio: 'inherit' }); } catch {}
  process.exit(1);
}
process.on('uncaughtException', parar);
process.on('unhandledRejection', parar);
try { require('./index.js').principal(); } catch (e) { parar(e); }
