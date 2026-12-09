// Prueba en Windows (GitHub Actions): abre el .exe como si fuera la primera vez, teclea y comprueba que no se cierra.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const exe = path.resolve(process.argv[2]);
const lad = fs.mkdtempSync(path.join(os.tmpdir(), 'lad-'));
const p = spawn(exe, [], { env: { ...process.env, LOCALAPPDATA: lad }, stdio: ['pipe', 'pipe', 'pipe'] });
let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
let salio = null; p.on('exit', c => { salio = c; });
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await espera(5000); p.stdin.write('12345\n');
  await espera(1500); p.stdin.write('corto\n');
  await espera(1500);
  const vivo = salio === null; p.kill();
  console.log(out);
  const mal = [];
  if (!vivo) mal.push('se ha cerrado solo (código ' + salio + ')');
  if (!/api_id:/.test(out)) mal.push('no pide el api_id');
  if (!/api_hash:/.test(out)) mal.push('no pide el api_hash');
  if (!/Son 32/.test(out)) mal.push('no avisa de un api_hash mal copiado');
  if (fs.existsSync(path.join(path.dirname(exe), 'SwitcherinoTelegram-error.txt'))) mal.push('ha apuntado un error: ' + fs.readFileSync(path.join(path.dirname(exe), 'SwitcherinoTelegram-error.txt'), 'utf8'));
  if (mal.length) { console.error('✘ ' + mal.join('; ')); process.exit(1); }
  console.log('✔ La ventana se queda abierta y va pidiendo los datos');
})();
