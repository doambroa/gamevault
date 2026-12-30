<?php
// GameVault — cuentas, sincronización y comunidad. Pensado para XAMPP (PHP 7.4+), sin base de datos:
// todo se guarda en ficheros JSON dentro de data/ (bloqueada desde el navegador).
//
// Cuentas:   ping, me, register, login, logout, password, profile
// Colección: collection (la mía), save (subir), upload (fotos propias)
// Comunidad: users, view (colección de otra persona, solo lectura), loans (zona de préstamos)
// Créditos Finales: creditos (juegos terminados de un usuario, si la app está instalada al lado)
// Retos Switcherino: retos, reto_aporte, reto_guardar, reto_borrar, reto_alias, porra_guardar, porra_voto, porra_ganador
// Perfiles por reclamar: colecciones cargadas de antemano (p. ej. de una hoja de cálculo) para gente
//   que aún no tiene cuenta. Su id empieza por «~». Quien tenga el enlace (o el usuario sugerido)
//   la reclama y pasa a su colección: claim. La lista con los enlaces la ven los administradores: pending.
//
// Si junto a esta carpeta existe «creditos» (la app Créditos Finales), las cuentas son LAS MISMAS:
// se usa su users.json y su sesión, así que quien entra en una está dentro de la otra.
// Las apps de Windows y Android no usan cookies: reciben un token y lo mandan en X-GV-Token.

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, X-GV-Token, X-GV, X-GV-Ingesta');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') { http_response_code(204); exit; }

$cfg = file_exists(__DIR__ . '/config.php') ? (require __DIR__ . '/config.php') : [];
if (!is_array($cfg)) $cfg = [];
$DIR     = __DIR__ . '/data';
$UPLOADS = __DIR__ . '/uploads';

// ── Créditos Finales al lado → cuentas compartidas ─────────────────────────────
$CRED = rtrim((string)($cfg['creditos_dir'] ?? (__DIR__ . '/../creditos')), '/\\');
$SHARED = empty($cfg['cuentas_propias']) && is_file("$CRED/api.php") && is_dir("$CRED/data");
$credCfg = [];
if ($SHARED && is_file("$CRED/config.php")) { $c = @include "$CRED/config.php"; if (is_array($c)) $credCfg = $c; }
$USERS   = $SHARED ? "$CRED/data/users.json" : "$DIR/users.json";
$INVITE  = (string)($cfg['invite_code'] ?? ($credCfg['invite_code'] ?? ''));
$SESSION = $SHARED ? ($credCfg['session_name'] ?? 'creditos') : ($cfg['session_name'] ?? 'gamevault');
$SESSION = preg_replace('/[^A-Za-z0-9_]/', '', (string)$SESSION) ?: 'gamevault';

$action = $_GET['action'] ?? '';
$TOKEN  = (string)($_SERVER['HTTP_X_GV_TOKEN'] ?? '');
$IS_POST = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';

function out($d, $code = 200) {
  http_response_code($code);
  echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
  exit;
}
function body() { $j = json_decode((string)file_get_contents('php://input'), true); return is_array($j) ? $j : []; }
function readJson($f, $def) { if (!is_file($f)) return $def; $j = json_decode((string)@file_get_contents($f), true); return is_array($j) ? $j : $def; }
function writeJson($f, $d, $pretty = true) {
  $flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | ($pretty ? JSON_PRETTY_PRINT : 0);
  $s = json_encode($d, $flags);
  if ($s === false) return false;
  // escribir en un temporal y renombrar: un corte de luz no deja el fichero a medias
  $tmp = $f . '.tmp' . mt_rand();
  if (file_put_contents($tmp, $s, LOCK_EX) === false) return false;
  if (!@rename($tmp, $f)) { $ok = file_put_contents($f, $s, LOCK_EX) !== false; @unlink($tmp); return $ok; }
  return true;
}
function ensureDirs() {
  global $DIR, $UPLOADS;
  foreach ([$DIR, $UPLOADS] as $d) if (!is_dir($d)) @mkdir($d, 0775, true);
  if (!is_file("$DIR/.htaccess")) @file_put_contents("$DIR/.htaccess", "Require all denied\nDeny from all\n");
  if (!is_file("$DIR/index.html")) @file_put_contents("$DIR/index.html", '');
  // en uploads/ solo se sirven imágenes: nada de PHP ni listados
  if (!is_file("$UPLOADS/.htaccess")) @file_put_contents("$UPLOADS/.htaccess",
    "Options -Indexes\n<IfModule mod_php.c>\n  php_flag engine off\n</IfModule>\n<IfModule mod_php7.c>\n  php_flag engine off\n</IfModule>\n" .
    "<FilesMatch \"\\.(php|phtml|phar|pl|py|cgi|html?|js)$\">\n  Require all denied\n</FilesMatch>\n" .
    "<IfModule mod_headers.c>\n  Header set Cache-Control \"public, max-age=31536000, immutable\"\n  Header set X-Content-Type-Options \"nosniff\"\n</IfModule>\n");
  if (!is_file("$UPLOADS/index.html")) @file_put_contents("$UPLOADS/index.html", '');
}
function users() { global $USERS; return readJson($USERS, []); }
function saveUsers($u) { global $USERS; ensureDirs(); return writeJson($USERS, $u); }
function validName($u) { return (bool)preg_match('/^[a-z0-9_-]{3,20}$/', (string)$u); }
function collFile($u) { global $DIR; return "$DIR/c_$u.json"; }
function profiles() { global $DIR; return readJson("$DIR/profiles.json", []); }
function resetsFile() { global $DIR; return "$DIR/resets.json"; }
function resetEnlace($t) {
  if (!preg_match('/^[a-f0-9]{48}$/', $t)) return null;
  $e = readJson(resetsFile(), [])['enlaces'][hash('sha256', $t)] ?? null;
  return $e && strtotime($e['caduca']) > time() ? $e : null;
}
function tokens() { global $DIR; return readJson("$DIR/tokens.json", []); }
// Peticiones de préstamo (data/requests.json); se guardan con bloqueo para que dos a la vez no se pisen
function reqs() { global $DIR; return readJson("$DIR/requests.json", []); }
function reqTx(callable $fn) {
  global $DIR; ensureDirs(); $f = "$DIR/requests.json";
  $h = fopen($f, 'c+'); if (!$h) out(['error' => 'No se pudo escribir en data/'], 500);
  flock($h, LOCK_EX);
  $l = json_decode(stream_get_contents($h) ?: '[]', true); if (!is_array($l)) $l = [];
  $fn($l);
  $l = array_values(array_filter($l, function ($r) { return $r['estado'] === 'pendiente' || ($r['answered'] ?? '') >= date('c', time() - 90 * 86400); }));
  ftruncate($h, 0); rewind($h); fwrite($h, json_encode($l, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
  fflush($h); flock($h, LOCK_UN); fclose($h);
}
// Fichero JSON con bloqueo (lectura-modificación-escritura sin pisarse)
function jsonTx($f, callable $fn) {
  ensureDirs();
  $h = fopen($f, 'c+'); if (!$h) out(['error' => 'No se pudo escribir en data/'], 500);
  flock($h, LOCK_EX);
  $d = json_decode(stream_get_contents($h) ?: '{}', true); if (!is_array($d)) $d = [];
  $r = $fn($d);
  ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
  fflush($h); flock($h, LOCK_UN); fclose($h);
  return $r;
}
// Avisos para una persona (petición recibida, respuesta, recordatorio…). Se guardan los 60 últimos.
function notify($to, $tipo, $de, $texto, $extra = []) {
  global $DIR;
  if (!$to || $to === $de) return;
  jsonTx("$DIR/notifs.json", function (&$d) use ($to, $tipo, $de, $texto, $extra) {
    $l = $d[$to] ?? [];
    $l[] = ['id' => bin2hex(random_bytes(5)), 'tipo' => $tipo, 'de' => $de, 'texto' => $texto, 'fecha' => date('c'), 'leida' => false] + $extra;
    $d[$to] = array_slice($l, -60);
  });
}
// Copia de seguridad semanal de todas las colecciones (data/backups), se hace sola con el primer acceso
// de la semana. Un único fichero comprimido por copia; se guardan las 8 últimas.
function backupDir() { global $DIR; return "$DIR/backups"; }
function makeBackup($motivo = 'semanal') {
  global $DIR;
  $bd = backupDir(); if (!is_dir($bd)) @mkdir($bd, 0775, true);
  $pack = ['gamevault' => 'copia', 'fecha' => date('c'), 'motivo' => $motivo, 'ficheros' => []];
  foreach (glob("$DIR/*.json") ?: [] as $f) {
    $n = basename($f);
    if ($n === 'tokens.json' || $n === 'igdb.json') continue;   // ni las sesiones de los aparatos ni las claves de IGDB se copian
    $pack['ficheros'][$n] = json_decode(file_get_contents($f), true);
  }
  $json = json_encode($pack, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  $gz = function_exists('gzencode');
  $name = 'gamevault-' . date('Y-m-d-His') . ($gz ? '.json.gz' : '.json');
  if (@file_put_contents("$bd/$name", $gz ? gzencode($json, 6) : $json) === false) return null;
  @file_put_contents("$bd/ultima.txt", (string)time());
  $all = listBackups();
  foreach (array_slice($all, 8) as $old) @unlink("$bd/" . $old['nombre']);
  return $name;
}
function listBackups() {
  $res = [];
  foreach (glob(backupDir() . '/gamevault-*.json*') ?: [] as $f) $res[] = ['nombre' => basename($f), 'fecha' => date('c', filemtime($f)), 'bytes' => filesize($f)];
  usort($res, function ($a, $b) { return strcmp($b['nombre'], $a['nombre']); });
  return $res;
}
function weeklyBackup() {
  $u = backupDir() . '/ultima.txt';
  $t = is_file($u) ? (int)@file_get_contents($u) : 0;
  if (time() - $t < 7 * 86400) return;
  @file_put_contents($u, (string)time());                   // primero la marca: así dos peticiones a la vez no copian dos veces
  makeBackup('semanal');
}
function pendings() { global $DIR; return readJson("$DIR/pending.json", []); }
function isPendingId($u) { return is_string($u) && preg_match('/^~[a-z0-9-]{2,40}$/', $u) && isset(pendings()[$u]); }
function isAdmin($u) { global $cfg; return $u && in_array($u, (array)($cfg['admins'] ?? ['soiber']), true); }

// ── Retos Switcherino: playlist de estación (un tema por día) y porra de los Game Awards ──────────
// Todo en data/retos.json: { playlists: {id: …}, porras: {id: …}, alias: {apodo: usuario} }
// Quién aporta/vota se guarda con una clave: el usuario, un perfil por reclamar (~id) o un apodo (@apodo)
// para la gente sin cuenta que el administrador añade a mano (como en los documentos de antes).
function retosFile() { global $DIR; return "$DIR/retos.json"; }
function retosData() { $d = readJson(retosFile(), []); return $d + ['playlists' => [], 'porras' => [], 'alias' => []]; }
function retosTx(callable $fn) {
  return jsonTx(retosFile(), function (&$d) use ($fn) {
    foreach (['playlists', 'porras', 'alias'] as $k) if (!isset($d[$k]) || !is_array($d[$k])) $d[$k] = [];
    return $fn($d);
  });
}
function hoyMadrid() { return new DateTime('now', new DateTimeZone('Europe/Madrid')); }
// Día del reto que toca hoy (1…n), 0 si aún no empezó, n+1 si ya terminó
function diaReto($pl) {
  if (empty($pl['inicio'])) return 0;
  $ini = DateTime::createFromFormat('!Y-m-d', $pl['inicio'], new DateTimeZone('Europe/Madrid'));
  if (!$ini) return 0;
  $hoy = DateTime::createFromFormat('!Y-m-d', hoyMadrid()->format('Y-m-d'), new DateTimeZone('Europe/Madrid'));
  $d = (int)$ini->diff($hoy)->format('%r%a') + 1;
  if ($d < 1) return 0;
  return min($d, count($pl['dias'] ?? []) + 1);
}
function normAlias($s) { return preg_replace('/[^a-z0-9]/', '', strtolower((string)$s)); }
// ¿A quién corresponde una clave? → {key, user?, display, avatar?, pending?, alias?}
function quienRetos($key, $alias) {
  static $all = null, $prof = null, $pend = null;
  if ($all === null) { $all = users(); $prof = profiles(); $pend = pendings(); }
  $k = (string)$key;
  if ($k !== '' && $k[0] === '@') {
    $a = substr($k, 1); $to = $alias[normAlias($a)] ?? null;
    if (!$to && isset($all[normAlias($a)])) $to = normAlias($a);
    if ($to && (isset($all[$to]) || isset($pend[$to]))) return ['alias' => $a] + quienRetos($to, $alias);
    return ['key' => $k, 'display' => $a, 'alias' => $a, 'sinCuenta' => true];
  }
  if (isset($all[$k])) return ['key' => $k] + publicUser($k, $all[$k], $prof);
  if (isset($pend[$k])) return ['key' => $k, 'user' => $k, 'display' => $pend[$k]['display'] ?? $k, 'pending' => true];
  return ['key' => $k, 'display' => $k, 'sinCuenta' => true];
}
function ytId($url) {
  $url = trim((string)$url);
  if (preg_match('~^[A-Za-z0-9_-]{11}$~', $url)) return $url;
  if (!preg_match('~^https?://~i', $url)) $url = 'https://' . $url;
  $p = parse_url($url); $h = strtolower(preg_replace('/^(www|m|music)\./', '', $p['host'] ?? ''));
  if ($h === 'youtu.be') $id = explode('/', trim($p['path'] ?? '', '/'))[0] ?? '';
  elseif ($h === 'youtube.com' || $h === 'youtube-nocookie.com') {
    parse_str($p['query'] ?? '', $q);
    $id = $q['v'] ?? '';
    if (!$id && preg_match('~/(?:embed|shorts|live|v)/([A-Za-z0-9_-]{11})~', $p['path'] ?? '', $m)) $id = $m[1];
  } else return null;
  return preg_match('~^[A-Za-z0-9_-]{11}$~', (string)$id) ? $id : null;
}
// Título del vídeo con oEmbed de YouTube (sin clave). Si no hay internet en el servidor, sin título.
function ytTitulo($id) {
  if (($f = getenv('GV_YT_FALSO')) && is_file($f)) { $t = readJson($f, [])[$id] ?? null; return $t ? ['titulo' => $t, 'canal' => 'Prueba'] : null; }   // solo en las pruebas
  $u = 'https://www.youtube.com/oembed?format=json&url=' . rawurlencode("https://www.youtube.com/watch?v=$id");
  $ctx = ['http' => ['timeout' => 6, 'ignore_errors' => true, 'header' => "User-Agent: GameVault\r\n"]];
  foreach ([ini_get('openssl.cafile'), dirname(PHP_BINARY) . '/extras/ssl/cacert.pem', 'C:/xampp/php/extras/ssl/cacert.pem'] as $ca)
    if ($ca && @is_file($ca)) { $ctx['ssl'] = ['cafile' => $ca]; break; }
  if (function_exists('curl_init')) {
    $ch = curl_init($u);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4] + (isset($ctx['ssl']) ? [CURLOPT_CAINFO => $ctx['ssl']['cafile']] : []));
    $r = curl_exec($ch);
  } else $r = @file_get_contents($u, false, stream_context_create($ctx));
  $j = $r ? json_decode($r, true) : null;
  return is_array($j) && !empty($j['title']) ? ['titulo' => mb_substr($j['title'], 0, 200), 'canal' => mb_substr((string)($j['author_name'] ?? ''), 0, 80)] : null;
}
// ── IGDB (base de datos de juegos de Twitch) ──────────────────────────────────────────────────────
// Las claves las pone un administrador en Ajustes y solo viven aquí, en data/igdb.json: nunca se devuelven.
// IGDB no se puede llamar desde el navegador (sin CORS y con clave secreta), así que buscan todos a través del servidor.
const IGDB_PLAT = [   // clave de consola de la app (imagen de src/data/consolas.js) → plataformas de IGDB
  'nes' => [18, 99], 'snes' => [19, 58], 'virtual-boy' => [87], 'nintendo-64' => [4], 'gamecube' => [21], 'wii' => [5], 'wii-u' => [41],
  'switch' => [130], 'switch-2' => [508], 'game-boy' => [33], 'game-boy-color' => [22], 'game-boy-advance' => [24], 'nintendo-ds' => [20, 159], 'nintendo-3ds' => [37, 137],
  'playstation' => [7], 'playstation-2' => [8], 'playstation-3' => [9], 'playstation-4' => [48], 'playstation-5' => [167], 'psp' => [38], 'ps-vita' => [46],
  'master-system' => [64], 'mega-drive' => [29], 'mega-cd' => [78], '32x' => [30], 'saturn' => [32], 'dreamcast' => [23], 'game-gear' => [35],
  'xbox' => [11], 'xbox-360' => [12], 'xbox-one' => [49], 'xbox-series-x' => [169], 'xbox-series-s' => [169], 'pc' => [6, 13],
  'neo-geo-aes' => [80, 79], 'neo-geo-cd' => [136], 'neo-geo-pocket-color' => [120, 119], 'atari-2600' => [59], 'atari-lynx' => [61], 'atari-jaguar' => [62],
  'commodore-64' => [15], 'amiga' => [16], 'amiga-cd32' => [114], 'zx-spectrum' => [26], 'amstrad-cpc' => [25], 'msx' => [27, 53],
  'pc-engine' => [86, 150], 'wonderswan' => [57], 'wonderswan-color' => [123], '3do' => [50], 'cd-i' => [117], 'arcade' => [52],
];
function igdbCfg() { global $DIR; return readJson("$DIR/igdb.json", []); }
// Varias peticiones POST a la vez. Devuelve [[codigo, texto], …]; código 0 = no se pudo conectar
function postVarios($pets) {
  $ca = null;
  foreach ([ini_get('curl.cainfo'), ini_get('openssl.cafile'), dirname(PHP_BINARY) . '/extras/ssl/cacert.pem', 'C:/xampp/php/extras/ssl/cacert.pem', 'C:/xampp/apache/bin/curl-ca-bundle.crt'] as $c) if ($c && @is_file($c)) { $ca = $c; break; }
  if (!function_exists('curl_multi_init')) return array_map(function ($p) use ($ca) {      // XAMPP trae curl desactivado: se hace con PHP a secas, una tras otra
    [$url, $cab, $cuerpo] = $p;
    if (!preg_grep('/^content-type:/i', $cab)) $cab[] = 'Content-Type: application/x-www-form-urlencoded';
    $cab[] = 'User-Agent: GameVault'; $cab[] = 'Connection: close';
    $h = @fopen($url, 'rb', false, stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $cab), 'content' => $cuerpo, 'timeout' => 12, 'ignore_errors' => true]] + ($ca ? ['ssl' => ['cafile' => $ca]] : [])));
    if (!$h) return [0, (string)(error_get_last()['message'] ?? '')];
    $cod = 0; foreach ((stream_get_meta_data($h)['wrapper_data'] ?? []) as $l) if (preg_match('~^HTTP/\S+ (\d{3})~', $l, $m)) $cod = (int)$m[1];
    $t = (string)stream_get_contents($h); fclose($h);
    return [$cod, $t];
  }, $pets);
  $m = curl_multi_init(); $hs = [];
  foreach ($pets as [$url, $cab, $cuerpo]) {
    $h = curl_init($url);
    curl_setopt_array($h, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $cuerpo, CURLOPT_HTTPHEADER => $cab, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_ENCODING => ''] + ($ca ? [CURLOPT_CAINFO => $ca] : []));
    curl_multi_add_handle($m, $h); $hs[] = $h;
  }
  do { $st = curl_multi_exec($m, $act); if ($act) curl_multi_select($m, 1); } while ($act && $st === CURLM_OK);
  $r = [];
  foreach ($hs as $h) { $r[] = [(int)curl_getinfo($h, CURLINFO_HTTP_CODE), (string)(curl_multi_getcontent($h) ?: curl_error($h))]; curl_multi_remove_handle($m, $h); }
  curl_multi_close($m);
  return $r;
}
// Pide un permiso temporal a Twitch (dura unos 60 días). → [token, caduca] o texto con el error
function igdbToken($id, $secreto) {
  $u = getenv('GV_IGDB_FALSO') ? getenv('GV_IGDB_FALSO') . '/token' : 'https://id.twitch.tv/oauth2/token';
  [$cod, $txt] = postVarios([[$u, [], http_build_query(['client_id' => $id, 'client_secret' => $secreto, 'grant_type' => 'client_credentials'])]])[0];
  $j = json_decode($txt, true);
  if ($cod === 200 && !empty($j['access_token'])) return [$j['access_token'], time() + max(60, (int)($j['expires_in'] ?? 3600) - 600)];
  if ($cod === 0) return 'El servidor no pudo conectar con Twitch';
  return $cod === 400 || $cod === 403 || $cod === 401 ? 'Twitch no acepta esas claves: revisa el Client ID y el Client Secret' : "Twitch respondió $cod";
}
// Consultas a /v4/games. Renueva el permiso si ha caducado. → lista de listas, o texto con el error
function igdbGames($consultas, $reintento = false) {
  global $DIR;
  $c = igdbCfg(); if (empty($c['id']) || empty($c['secreto'])) return 'IGDB no está configurado';
  if (empty($c['token']) || ($c['caduca'] ?? 0) < time() || $reintento) {
    $t = igdbToken($c['id'], $c['secreto']); if (is_string($t)) return $t;
    [$c['token'], $c['caduca']] = $t;
    jsonTx("$DIR/igdb.json", function (&$d) use ($t) { $d['token'] = $t[0]; $d['caduca'] = $t[1]; });
  }
  $u = (getenv('GV_IGDB_FALSO') ?: 'https://api.igdb.com/v4') . '/games';
  $cab = ['Client-ID: ' . $c['id'], 'Authorization: Bearer ' . $c['token'], 'Accept: application/json', 'Content-Type: text/plain'];
  $pide = function ($qs) use ($u, $cab) { return postVarios(array_map(function ($q) use ($u, $cab) { return [$u, $cab, $q]; }, $qs)); };
  $rs = $pide($consultas);
  $cods = array_column($rs, 0);
  if (in_array(401, $cods, true) && !$reintento) return igdbGames($consultas, true);
  if (in_array(429, $cods, true)) { usleep(1100000); $rs = $pide($consultas); }      // máximo 4 por segundo entre todos
  $ok = [];
  foreach ($rs as [$cod, $txt]) { $j = json_decode($txt, true); if ($cod === 200 && is_array($j)) $ok[] = $j; }
  if (!$ok) return $rs[0][0] === 0 ? 'El servidor no pudo conectar con IGDB' : 'IGDB respondió ' . $rs[0][0];
  return $ok;
}
function igdbNorm($s) {
  $s = mb_strtolower((string)$s, 'UTF-8');
  $s = strtr($s, ['á'=>'a','à'=>'a','ä'=>'a','â'=>'a','é'=>'e','è'=>'e','ë'=>'e','ê'=>'e','í'=>'i','ï'=>'i','î'=>'i','ó'=>'o','ö'=>'o','ô'=>'o','ō'=>'o','ú'=>'u','ü'=>'u','û'=>'u','ū'=>'u','ñ'=>'n','ç'=>'c','&'=>' and ']);
  $s = preg_replace("/['’`´]/u", '', $s);
  return trim(preg_replace('/[^a-z0-9]+/', ' ', $s));
}
function igdbGenero($g) {
  $n = array_column($g['genres'] ?? [], 'name'); $temas = array_column($g['themes'] ?? [], 'name');
  $orden = ['Role-playing (RPG)' => 'RPG', 'Fighting' => 'Lucha', 'Racing' => 'Carreras', 'Sport' => 'Deportes', 'Platform' => 'Plataformas', 'Shooter' => 'Shooter',
    'Real Time Strategy (RTS)' => 'Estrategia', 'Turn-based strategy (TBS)' => 'Estrategia', 'Tactical' => 'Estrategia', 'Strategy' => 'Estrategia', 'MOBA' => 'Estrategia',
    'Music' => 'Música', 'Puzzle' => 'Puzzle', 'Simulator' => 'Simulación', "Hack and slash/Beat 'em up" => 'Acción', 'Arcade' => 'Acción',
    'Adventure' => 'Aventura', 'Point-and-click' => 'Aventura', 'Visual Novel' => 'Aventura', 'Indie' => 'Indie'];
  if (in_array('Horror', $temas, true) && !in_array('Role-playing (RPG)', $n, true)) return 'Terror';
  foreach ($orden as $k => $v) if (in_array($k, $n, true)) return $v;
  return $n ? 'Otro' : null;
}
// Fecha de salida en Europa (o mundial) en esa consola; si no, la primera de esa consola; si no, la primera de todas
function igdbFecha($g, $plats) {
  $mejor = null; $pn = 9;
  foreach (($g['release_dates'] ?? []) as $r) {
    if (empty($r['date'])) continue;
    $suya = !$plats || in_array((int)($r['platform'] ?? 0), $plats, true); if (!$suya) continue;
    $reg = strtolower((string)(is_array($r['release_region'] ?? null) ? ($r['release_region']['region'] ?? '') : ''));
    $p = $reg === 'europe' ? 0 : ($reg === 'worldwide' ? 1 : 2);
    if (!$plats) $p = 2;                                   // sin consola elegida: la primera salida
    if ($p < $pn || ($p === $pn && $r['date'] < $mejor)) { $mejor = $r['date']; $pn = $p; }
  }
  if ($mejor === null) $mejor = $g['first_release_date'] ?? null;
  return $mejor === null ? null : gmdate('Y-m-d', (int)$mejor);
}
function igdbJuego($g, $plats) {
  $img = function ($i, $t) { return !empty($i['image_id']) && preg_match('/^[a-z0-9_]+$/i', $i['image_id']) ? "https://images.igdb.com/igdb/image/upload/$t/{$i['image_id']}.jpg" : null; };
  $des = null;
  foreach (($g['involved_companies'] ?? []) as $c) if (!empty($c['developer']) && !empty($c['company']['name'])) { $des = $c['company']['name']; break; }
  $caps = array_values(array_filter(array_map(function ($s) use ($img) { return $img($s, 't_1080p'); }, array_slice(array_merge($g['screenshots'] ?? [], $g['artworks'] ?? []), 0, 6))));
  return ['id' => 'igdb:' . (int)$g['id'], 'nombre' => (string)$g['name'], 'fecha' => igdbFecha($g, $plats), 'genero' => igdbGenero($g), 'desarrolladora' => $des,
    'portada' => isset($g['cover']) ? $img($g['cover'], 't_cover_big_2x') : null, 'capturas' => $caps,
    'descripcion' => mb_substr((string)($g['summary'] ?? ''), 0, 600), 'plataformas' => array_values(array_filter(array_column($g['platforms'] ?? [], 'name')))];
}
// Busca juegos por nombre (también a medio escribir), solo de una consola si se indica. → lista ordenada o texto con el error
function igdbBuscar($q, $clave, $n) {
  $q = trim(preg_replace('/\s+/u', ' ', preg_replace('/["\\\\*;{}\x00-\x1f]+/u', ' ', $q)));
  if (mb_strlen($q) < 2) return [];
  $q = mb_substr($q, 0, 80);
  $plats = IGDB_PLAT[$clave] ?? [];
  $campos = 'fields name,cover.image_id,first_release_date,genres.name,themes.name,platforms.name,involved_companies.developer,involved_companies.company.name,screenshots.image_id,artworks.image_id,summary,alternative_names.name,game_type,total_rating_count,hypes,release_dates.date,release_dates.platform,release_dates.release_region.region;';
  $basico = 'fields name,cover.image_id,first_release_date,genres.name,platforms.name,involved_companies.developer,involved_companies.company.name,screenshots.image_id,summary;';
  $w = $plats ? 'platforms = (' . implode(',', $plats) . ')' : '';
  $qs = function ($f) use ($q, $w) { return [
    // el buscador de IGDB (entiende palabras sueltas y nombres alternativos)…
    "search \"$q\"; $f" . ($w ? " where $w;" : '') . ' limit 30;',
    // …y además los que contienen lo que se lleva escrito, aunque la última palabra esté a medias
    "$f where (name ~ *\"$q\"* | alternative_names.name ~ *\"$q\"*)" . ($w ? " & $w" : '') . '; sort total_rating_count desc; limit 30;',
  ]; };
  $r = igdbGames($qs($campos));
  if ($r === 'IGDB respondió 400') $r = igdbGames($qs($basico));      // si IGDB retira algún campo, seguimos con los de siempre
  if (is_string($r)) return $r;
  $nq = igdbNorm($q); $todos = []; $pos = 0;
  foreach ($r as $lista) foreach ($lista as $g) {
    if (empty($g['id']) || empty($g['name']) || isset($todos[$g['id']])) continue;
    if (in_array((int)($g['game_type'] ?? 0), [1, 5, 7, 14], true)) continue;     // DLC, mods, temporadas y actualizaciones
    $nombres = array_merge([$g['name']], array_column($g['alternative_names'] ?? [], 'name'));
    $p = 9;
    foreach ($nombres as $k => $nm) {
      $x = igdbNorm($nm); $e = $k ? 0.5 : 0;
      if ($x === $nq) $p = min($p, 0 + $e);
      elseif (strpos($x, $nq) === 0) $p = min($p, 1 + $e);
      elseif (strpos(" $x", " $nq") !== false) $p = min($p, 2 + $e);
      elseif ($nq !== '' && !array_diff(explode(' ', $nq), explode(' ', $x))) $p = min($p, 3 + $e);
    }
    $todos[$g['id']] = ['g' => $g, 'p' => $p, 'v' => (int)($g['total_rating_count'] ?? 0) + (int)($g['hypes'] ?? 0), 'o' => $pos++];
  }
  $todos = array_values($todos);
  usort($todos, function ($a, $b) { return [$a['p'], -$a['v'], $a['o']] <=> [$b['p'], -$b['v'], $b['o']]; });
  return array_map(function ($x) use ($plats) { return igdbJuego($x['g'], $plats); }, array_slice($todos, 0, $n));
}

// Lo que ve cada uno de una porra: los votos de los demás solo cuando se cierra
function porraCerrada($po) { return ($po['estado'] ?? '') === 'cerrada' || (!empty($po['cierre']) && strtotime($po['cierre']) <= time()); }
function porraPuntos($po) {
  $pts = [];
  foreach (($po['votos'] ?? []) as $k => $v) {
    $p = 0; $ac = 0;
    foreach (($po['categorias'] ?? []) as $c) {
      if (!empty($c['ganador']) && ($v[$c['id']] ?? null) === $c['ganador']) { $p += max(1, (int)($c['puntos'] ?? 1)); $ac++; }
    }
    $pts[$k] = ['puntos' => $p, 'aciertos' => $ac];
  }
  return $pts;
}
function porraVista($po, $me, $alias, $admin) {
  $cerr = porraCerrada($po);
  $votos = $po['votos'] ?? [];
  $res = $po; unset($res['votos'], $res['avisados']);
  $res['cerrada'] = $cerr;
  $res['mios'] = $votos[$me] ?? (object)[];
  $pts = porraPuntos($po);
  $part = [];
  foreach ($votos as $k => $v) {
    $row = ['quien' => quienRetos($k, $alias), 'n' => count($v)];
    // antes del cierre nadie ve los votos de los demás (el administrador solo los que mete él por otros)
    if ($cerr || ($admin && ($k[0] === '@' || $k[0] === '~'))) $row['votos'] = $v;
    if ($cerr) $row += $pts[$k];
    $part[] = $row;
  }
  $res['participantes'] = $part;
  $res['ganadoresPuestos'] = count(array_filter($po['categorias'] ?? [], function ($c) { return !empty($c['ganador']); }));
  return $res;
}
function playlistVista($pl, $alias, $me = null, $adm = false) {
  $res = $pl; $res['hoy'] = diaReto($pl);
  unset($res['votos']);
  $ap = [];
  foreach (($pl['aportes'] ?? []) as $dia => $l) foreach ($l as $k => $a) $ap[$dia][(string)$k] = $a + ['quien' => quienRetos($k, $alias)];
  $res['aportes'] = (object)$ap;
  // Votación del mejor tema de cada día: abierta hasta que el administrador la cierra
  if (($pl['estado'] ?? '') !== 'borrador') {
    $votos = plVotosValidos($pl);
    $abierta = ($pl['votacion']['estado'] ?? 'abierta') !== 'cerrada';
    $porDia = []; foreach ($votos as $v => $dias) foreach ($dias as $dia => $k) $porDia[$dia] = ($porDia[$dia] ?? 0) + 1;
    $res['votacion'] = ['abierta' => $abierta, 'cerrada' => $pl['votacion']['fecha'] ?? null, 'votantes' => count($votos),
      'porDia' => (object)$porDia, 'mios' => (object)($me !== null ? ($votos[$me] ?? []) : [])];
    // El recap (quién ganó cada día, con cuántos votos y de quién): para todos cuando se cierra; el administrador lo puede ver antes
    if (!$abierta || $adm) $res['recap'] = plRecap($pl, $votos, $alias);
  }
  return $res;
}
// Votos que siguen valiendo: el tema votado sigue ahí y es el mismo vídeo (si alguien cambia su tema, los votos a ese tema se caen)
function plVotosValidos($pl) {
  $res = [];
  foreach (($pl['votos'] ?? []) as $v => $dias) foreach ((array)$dias as $dia => $x) {
    $a = $pl['aportes'][$dia][$x['k'] ?? ''] ?? null;
    if ($a && ($a['yt'] ?? '') === ($x['yt'] ?? '')) $res[(string)$v][(int)$dia] = (string)$x['k'];
  }
  return $res;
}
function plRecap($pl, $votos, $alias) {
  $n = count($pl['dias'] ?? []); $dias = []; $copas = [];
  for ($i = 1; $i <= $n; $i++) {
    $l = $pl['aportes'][$i] ?? []; if (!$l) continue;
    $temas = [];
    foreach ($l as $k => $a) $temas[(string)$k] = ['key' => (string)$k, 'yt' => $a['yt'] ?? '', 'titulo' => $a['titulo'] ?? '', 'url' => $a['url'] ?? '', 'quien' => quienRetos($k, $alias), 'votos' => 0, 'votantes' => []];
    foreach ($votos as $v => $vd) if (isset($vd[$i], $temas[$vd[$i]])) { $temas[$vd[$i]]['votos']++; $temas[$vd[$i]]['votantes'][] = quienRetos($v, $alias); }
    $temas = array_values($temas);
    usort($temas, function ($x, $y) { return $y['votos'] <=> $x['votos'] ?: strcmp($x['titulo'], $y['titulo']); });
    $max = $temas[0]['votos'];
    $ganadores = $max > 0 ? array_values(array_filter($temas, function ($t) use ($max) { return $t['votos'] === $max; })) : [];
    foreach ($ganadores as $g) { $q = $g['quien']; $ck = $q['user'] ?? $q['key'] ?? $g['key']; $copas[$ck] = ['quien' => $q, 'dias' => ($copas[$ck]['dias'] ?? 0) + 1, 'votos' => ($copas[$ck]['votos'] ?? 0) + $g['votos']]; }
    $dias[] = ['dia' => $i, 'frase' => $pl['dias'][$i - 1]['t'] ?? '', 'votos' => array_sum(array_column($temas, 'votos')), 'ganadores' => $ganadores, 'temas' => $temas];
  }
  $copas = array_values($copas);
  usort($copas, function ($x, $y) { return $y['dias'] <=> $x['dias'] ?: $y['votos'] <=> $x['votos']; });
  return ['dias' => $dias, 'copas' => $copas];
}
// Avisos de los retos, se crean al consultar los avisos: «hoy toca el día N», «ya puedes hacer la porra»…
function avisosRetos($u) {
  global $DIR;
  if (!is_file(retosFile())) return;
  $d = retosData(); $ya = [];
  foreach ((readJson("$DIR/notifs.json", [])[$u] ?? []) as $n) if (!empty($n['clave'])) $ya[$n['clave']] = true;
  foreach ($d['playlists'] as $pl) {
    if (($pl['estado'] ?? '') !== 'activo') continue;
    $h = diaReto($pl); $n = count($pl['dias'] ?? []);
    if ($h < 1 || $h > $n) continue;
    $clave = "pl:{$pl['id']}:$h";
    if (isset($ya[$clave]) || isset($pl['aportes'][$h][$u])) continue;
    notify($u, 'reto', 'switcherino', "Día $h de «{$pl['titulo']}»: " . mb_substr($pl['dias'][$h - 1]['t'] ?? '', 0, 160), ['clave' => $clave, 'link' => '/retos']);
  }
  foreach ($d['porras'] as $po) {
    if (($po['estado'] ?? '') !== 'abierta' || porraCerrada($po)) continue;
    $faltan = count($po['categorias'] ?? []) - count($po['votos'][$u] ?? []);
    $clave = "po:{$po['id']}";
    if (!isset($ya[$clave]) && $faltan > 0) notify($u, 'porra', 'switcherino', "¡Ya puedes hacer tu porra: «{$po['titulo']}»!", ['clave' => $clave, 'link' => '/retos/porra']);
    $clave2 = "po:{$po['id']}:ultimo";
    if (!isset($ya[$clave2]) && $faltan > 0 && !empty($po['cierre']) && strtotime($po['cierre']) - time() < 36 * 3600)
      notify($u, 'porra', 'switcherino', "Te faltan $faltan categorías de la porra y se cierra pronto", ['clave' => $clave2, 'link' => '/retos/porra']);
  }
}
function leerAvisoClave($u, $clave) {
  global $DIR;
  if (!is_file("$DIR/notifs.json")) return;
  jsonTx("$DIR/notifs.json", function (&$d) use ($u, $clave) { foreach (($d[$u] ?? []) as $k => $n) if (($n['clave'] ?? '') === $clave) $d[$u][$k]['leida'] = true; });
}
function slugId($s) { $s = strtr(mb_strtolower((string)$s), ['á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ü'=>'u','ñ'=>'n','ç'=>'c','à'=>'a','è'=>'e','ò'=>'o']); $s = trim(preg_replace('/[^a-z0-9]+/', '-', $s), '-'); return substr($s ?: 'reto', 0, 40) . '-' . substr(bin2hex(random_bytes(3)), 0, 4); }
function txt($s, $n) { return mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$s)), 0, $n); }

// ── Telegram: los vídeos de YouTube que la gente pone en el grupo («Switcherino 2») van a la playlist ──
// Los lee el programa «Switcherino Telegram» en el PC del administrador, con su propia cuenta (sin bots en el grupo),
// y los manda aquí (tg_ingesta, con la clave de data/telegram.json). También se puede subir el historial exportado.
// data/telegram.json: { clave, programa: {visto, version, chat}, gente: {tgId: {username, nombre, usuario?}} }
// data/telegram-log.json: los últimos mensajes con enlace y qué se hizo con cada uno (para revisarlo desde la web).
// Reglas: solo cuenta para el día de la fecha del mensaje (hora de Madrid); nunca toca otros días.
// Si alguien manda otro tema ese mismo día, vale el último. Los tráileres y similares no cuentan.
// Los temas de una playlist en marcha que iban con un apodo (@x) pasan a la cuenta, si ese día no tenía ya uno
function retosMoverClave($apodo, $to) {
  if (!is_file(retosFile())) return;
  $n = normAlias(substr($apodo, 1));
  retosTx(function (&$d) use ($n, $to) {
    foreach ($d['playlists'] as $pk => $pl) {
      if (($pl['estado'] ?? '') !== 'activo') continue;
      foreach (($pl['aportes'] ?? []) as $dia => $l) foreach ($l as $k => $a) {
        if ($k === '' || $k[0] !== '@' || normAlias(substr($k, 1)) !== $n) continue;
        if (!isset($l[$to])) $d['playlists'][$pk]['aportes'][$dia][$to] = $a;
        unset($d['playlists'][$pk]['aportes'][$dia][$k]);
      }
    }
  });
}
function tgFile() { global $DIR; return "$DIR/telegram.json"; }
function tgCfg() { return readJson(tgFile(), []); }
// Enlaces de YouTube de un texto, en orden: [{id, url, antes}] («antes» = el texto desde el enlace anterior)
function tgEnlaces($text) {
  $res = [];
  if (!preg_match_all('~(?:https?://)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)/[^\s<>"\'\)\]]+~iu', (string)$text, $m, PREG_OFFSET_CAPTURE)) return $res;
  $pos = 0;
  foreach ($m[0] as [$url, $off]) {
    $id = ytId(rtrim($url, '.,;!?'));
    if ($id) $res[] = ['id' => $id, 'url' => rtrim($url, '.,;!?'), 'antes' => substr($text, $pos, $off - $pos), 'despues' => ''];
    $pos = $off + strlen($url);
  }
  if ($res) $res[count($res) - 1]['despues'] = substr($text, $pos);
  return $res;
}
// «Día 5», «dia 5», «día nº 5», «#5» → 5 (0 si no lo dice)
function tgDiaDicho($s) {
  if (preg_match_all('~(?:\bd[ií]a\s*(?:n\.?\s*º?|nº)?\s*|#)(\d{1,2})\b~iu', (string)$s, $m)) return (int)end($m[1]);
  return 0;
}
// Día de la playlist en una fecha (Y-m-d de Madrid): 1…n, 0 fuera
function diaEnFecha($pl, $ymd) {
  if (empty($pl['inicio'])) return 0;
  $tz = new DateTimeZone('Europe/Madrid');
  $ini = DateTime::createFromFormat('!Y-m-d', $pl['inicio'], $tz); $f = DateTime::createFromFormat('!Y-m-d', $ymd, $tz);
  if (!$ini || !$f) return 0;
  $d = (int)$ini->diff($f)->format('%r%a') + 1;
  return $d >= 1 && $d <= count($pl['dias'] ?? []) ? $d : 0;
}
function tgEsTrailer($titulo) {
  return (bool)preg_match('~\b(tr[aá]iler|teaser|gameplay|reveal|announce(ment)?|anuncio|review|an[aá]lisis|nintendo direct|state of play|showcase|unboxing|speedrun|walkthrough|let\'?s play|reacci[oó]n|reaction)\b~iu', (string)$titulo);
}
// Quién es en GameVault una persona de Telegram → clave de los retos
function tgClave($tgId, $username, $nombre, $alias) {
  $g = tgCfg()['gente'][(string)$tgId] ?? [];
  if (!empty($g['usuario'])) return $g['usuario'];
  $all = users(); $pend = pendings();
  foreach ([$username, $nombre] as $c) {
    $n = normAlias($c); if ($n === '') continue;
    $to = $alias[$n] ?? null;
    if ($to && (isset($all[$to]) || isset($pend[$to]))) return $to;
    if (isset($all[$n])) return $n;
  }
  return '@' . txt($username !== '' ? $username : ($nombre !== '' ? $nombre : "tg$tgId"), 30);
}
function tgLog($entradas) {
  global $DIR;
  if (!$entradas) return;
  jsonTx("$DIR/telegram-log.json", function (&$l) use ($entradas) { foreach ($entradas as $e) $l[] = $e; $l = array_slice($l, -150); });
}
// ¿Ese tema ya salió en este evento o en uno anterior? Mismo vídeo de YouTube, o mismo título (sin mayúsculas,
// acentos, signos ni coletillas entre paréntesis como «(Official)» u «[OST]»), o las mismas palabras en otro orden. Devuelve dónde (el primero, por fecha del evento) o null.
function tituloNorm($t) {
  $t = mb_strtolower((string)$t);
  // de lo que va entre paréntesis/corchetes solo se quitan las coletillas («Official», «OST», «HQ»…): «Winter (Ancient)» y «Winter (Nocturne of Ice)» son temas distintos
  $t = preg_replace('~[\(\[\{][^\)\]\}]*\b(official|oficial|ost|hq|hd|soundtrack|music|musica|audio|video|remaster(ed)?|extended|1080p|4k|lyrics)\b[^\)\]\}]*[\)\]\}]~u', ' ', $t);
  $t = strtr($t, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
  return preg_replace('~[^a-z0-9]+~', '', $t);
}
// Las palabras que importan de un título, en cualquier orden: «Outset Island - The Legend of Zelda: The Wind Waker OST» y
// «The Legend of Zelda The Wind Waker HD OST 'Outset Island'» son el mismo tema. '' si no quedan al menos dos.
function tituloPalabras($t) {
  $t = strtr(mb_strtolower((string)$t), ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ä' => 'a', 'ã' => 'a', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'í' => 'i', 'ì' => 'i', 'î' => 'i', 'ï' => 'i',
    'ó' => 'o', 'ò' => 'o', 'ô' => 'o', 'ö' => 'o', 'õ' => 'o', 'ō' => 'o', 'ú' => 'u', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ū' => 'u', 'ñ' => 'n', 'ç' => 'c', '’' => "'"]);
  $t = preg_replace("~'s\\b~u", '', $t);
  $t = preg_replace('~^\s*(?:\d{1,3}\s*[-–—.:)]+\s*|0\d\s+)~u', '', $t);      // número de pista: «18 - …», «07. …»
  preg_match_all('~[\p{L}\p{N}]+~u', $t, $m);
  static $sobran = ['the', 'of', 'a', 'an', 'and', 'in', 'to', 'for', 'from', 'de', 'la', 'el', 'los', 'las', 'del', 'y', 'o', 'by', 'ost', 'osts', 'hd', 'hq', 'official', 'oficial', 'original', 'soundtrack',
    'music', 'musica', 'audio', 'video', 'remaster', 'remastered', 'extended', 'full', 'game', 'videogame', 'theme', 'song', 'bgm', 'vgm', 'version', 'track', '4k', '1080p', 'high', 'quality'];
  // números romanos = arábigos («VII» = «7»); la X suelta solo en Final Fantasy: «Mega Man X» no es «Mega Man 10»
  static $rom = ['ii' => '2', 'iii' => '3', 'iv' => '4', 'v' => '5', 'vi' => '6', 'vii' => '7', 'viii' => '8', 'ix' => '9', 'xi' => '11', 'xii' => '12', 'xiii' => '13', 'xiv' => '14', 'xv' => '15', 'xvi' => '16'];
  foreach ($m[0] as $i => $p) $m[0][$i] = $p === 'x' && ($m[0][$i - 1] ?? '') === 'fantasy' ? '10' : ($rom[$p] ?? $p);
  if (in_array('zelda', $m[0], true)) $m[0] = array_diff($m[0], ['legend']);      // «The Legend of Zelda» = «Zelda»
  $w = array_values(array_unique(array_diff($m[0], $sobran))); sort($w, SORT_STRING);
  return count($w) >= 2 ? implode(' ', $w) : '';
}
function temaRepetido($yt, $titulo, $pid, $dia, $key) {
  $d = retosData(); $tn = tituloNorm($titulo); $tn = strlen($tn) >= 6 ? $tn : ''; $tp = tituloPalabras($titulo);
  $pls = array_values($d['playlists']);
  usort($pls, function ($a, $b) { return strcmp($a['inicio'] ?? '', $b['inicio'] ?? ''); });
  foreach ($pls as $pl) {
    if (($pl['estado'] ?? '') === 'borrador') continue;
    foreach (($pl['aportes'] ?? []) as $di => $l) foreach ($l as $k => $a) {
      if ($pl['id'] === $pid && (int)$di === (int)$dia && (string)$k === (string)$key) continue;   // es él mismo
      $igual = ($a['yt'] ?? '') === $yt || ($tn !== '' && tituloNorm($a['titulo'] ?? '') === $tn) || ($tp !== '' && tituloPalabras($a['titulo'] ?? '') === $tp);
      if ($igual) return ['evento' => $pl['titulo'] ?? $pl['id'], 'pid' => $pl['id'], 'dia' => (int)$di,
        'frase' => $pl['dias'][(int)$di - 1]['t'] ?? '', 'quien' => quienRetos($k, $d['alias'])['display'] ?? (string)$k, 'titulo' => $a['titulo'] ?? ''];
    }
  }
  return null;
}
// Mete una tanda de mensajes (del programa del PC o de un historial exportado), del más viejo al más nuevo
function tgMeterMensajes($ms, $origen) {
  usort($ms, function ($x, $y) { return ((int)($x['unix'] ?? 0)) <=> ((int)($y['unix'] ?? 0)); });
  $todo = []; $cuenta = ['puesto' => 0, 'cambiado' => 0, 'ya' => 0, 'no' => 0, 'fuera' => 0];
  foreach ($ms as $m) {
    if (!is_array($m) || empty($m['unix'])) continue;
    $m['text'] = mb_substr((string)($m['text'] ?? ''), 0, 4000);
    $m['tgId'] = preg_replace('/\D/', '', (string)($m['tgId'] ?? ''));
    if ($m['tgId'] !== '') jsonTx(tgFile(), function (&$c) use (&$m) {
      $id = $m['tgId']; $c['gente'][$id] = ($c['gente'][$id] ?? []);
      if (($m['username'] ?? '') !== '') $c['gente'][$id]['username'] = txt($m['username'], 40); else $m['username'] = (string)($c['gente'][$id]['username'] ?? '');
      if (($m['nombre'] ?? '') !== '') $c['gente'][$id]['nombre'] = txt($m['nombre'], 60);
    });
    $r = tgProcesar($m, $origen);
    foreach ($r as $x) { $cuenta[$x['hecho']] = ($cuenta[$x['hecho']] ?? 0) + 1; if ($x['hecho'] !== 'fuera') $todo[] = $x; }
  }
  tgLog($todo);
  return ['ok' => true, 'cuenta' => $cuenta, 'detalle' => array_slice(array_reverse($todo), 0, 200)];
}
// Mete los enlaces de un mensaje. $m = {msgId, tgId, username, nombre, unix, editado?, text}. Devuelve lo que hizo con cada enlace.
function tgProcesar($m, $origen = 'telegram') {
  $links = tgEnlaces($m['text'] ?? '');
  if (!$links) return [];
  $ymd = (new DateTime('@' . (int)$m['unix']))->setTimezone(new DateTimeZone('Europe/Madrid'))->format('Y-m-d');
  $cuando = (int)($m['editado'] ?? 0) ?: (int)$m['unix'];
  $d0 = retosData();
  $pl = null; $hoyDia = 0;
  foreach ($d0['playlists'] as $p) if (($p['estado'] ?? '') === 'activo' && ($h = diaEnFecha($p, $ymd))) { $pl = $p; $hoyDia = $h; break; }
  $quien = trim(($m['username'] ?? '') !== '' ? '@' . $m['username'] : (string)($m['nombre'] ?? ''));
  $base = ['msg' => $m['msgId'] ?? $m['id'] ?? null, 'de' => $quien, 'fecha' => date('c', (int)$m['unix']), 'origen' => $origen];
  if (!$pl) { $r = []; foreach ($links as $l) $r[] = $base + ['yt' => $l['id'], 'hecho' => 'fuera', 'motivo' => 'Ese día no hay ninguna playlist en marcha']; return $r; }
  $key = tgClave($m['tgId'], (string)($m['username'] ?? ''), (string)($m['nombre'] ?? ''), $d0['alias']);
  // A qué día va: si el mensaje dice «Día 2» (o «#2»), a ese día (si ya ha llegado); si no, al día de hoy.
  // Sin día escrito nunca se tocan los días anteriores. El mismo vídeo repetido (el enlace y su vista previa,
  // youtu.be y youtube.com…) es uno; de los enlaces sin día escrito solo cuenta el último.
  $distintos = count(array_unique(array_column($links, 'id')));
  $elegidos = [];
  foreach ($links as $k => $l) {
    $d = $distintos === 1 ? tgDiaDicho($m['text'] ?? '') : (tgDiaDicho($l['antes']) ?: ($k === count($links) - 1 ? tgDiaDicho($l['despues']) : 0));
    if ($d >= 1 && $d <= $hoyDia) { unset($elegidos[$l['id']]); $elegidos[$l['id']] = [$l, $d, true]; }
  }
  $sinDia = null; foreach ($links as $l) if (!isset($elegidos[$l['id']])) $sinDia = $l;
  if ($sinDia) $elegidos[$sinDia['id']] = [$sinDia, $hoyDia, false];
  $links = []; $dias = []; $explicito = [];
  foreach (array_values($elegidos) as $k => [$l, $d, $x]) { $links[$k] = $l; $dias[$k] = $d; $explicito[$k] = $x; }
  $n = count($links);
  $res = [];
  foreach ($links as $k => $l) {
    $dia = $dias[$k]; $e = $base + ['yt' => $l['id'], 'dia' => $dia, 'quien' => $key, 'pid' => $pl['id']];
    if ($dia > $hoyDia) { $res[] = $e + ['hecho' => 'no', 'motivo' => "El día $dia aún no ha llegado"]; continue; }
    if ($dia < 1 || $dia > count($pl['dias'])) { $res[] = $e + ['hecho' => 'no', 'motivo' => 'Ese día no existe']; continue; }
    // el mismo vídeo ese día ya está puesto con otra clave (p. ej. lo metió el administrador a mano):
    // es esa persona, y se aprende para sus siguientes mensajes
    // (solo si no se sabe quién es: dos personas con cuenta pueden elegir el mismo tema)
    $otro = null;
    // (y solo contra uno puesto a mano —no desde Telegram— de alguien que aún no está unido a otra persona de Telegram)
    if ($key[0] === '@') {
      $unidos = []; foreach ((tgCfg()['gente'] ?? []) as $gid => $g) if (!empty($g['usuario']) && (string)$gid !== (string)($m['tgId'] ?? '')) $unidos[$g['usuario']] = true;
      foreach (($d0['playlists'][$pl['id']]['aportes'][$dia] ?? []) as $k2 => $a2)
        if (($a2['yt'] ?? '') === $l['id'] && (string)$k2 !== $key && ($a2['via'] ?? '') !== 'telegram' && empty($unidos[(string)$k2])) $otro = (string)$k2;
    }
    if ($otro !== null) {
      if ($otro[0] !== '@' && ($m['tgId'] ?? '') !== '') {
        jsonTx(tgFile(), function (&$c) use ($m, $otro) { $id = (string)$m['tgId']; if (empty($c['gente'][$id]['usuario'])) $c['gente'][$id]['usuario'] = $otro; });
        $key = $otro;
      }
      $res[] = $e + ['hecho' => 'ya', 'quien' => $otro, 'titulo' => $d0['playlists'][$pl['id']]['aportes'][$dia][$otro]['titulo'] ?? '']; continue;
    }
    $ya = $d0['playlists'][$pl['id']]['aportes'][$dia][$key] ?? null;
    // un mensaje que no es de hoy (el PC estuvo apagado, o alguien edita uno viejo) solo rellena ese día si estaba vacío
    if ($ya && $dia !== diaReto($pl) && empty($explicito[$k]) && $origen !== 'importado') { $res[] = $e + ['hecho' => 'no', 'motivo' => 'Es de otro día y ese día ya tenía tema: no se toca', 'titulo' => '']; continue; }
    if ($ya && ($ya['yt'] ?? '') === $l['id']) { $res[] = $e + ['hecho' => 'ya', 'titulo' => $ya['titulo'] ?? '']; continue; }
    if ($ya && strtotime($ya['fecha'] ?? '') > $cuando) { $res[] = $e + ['hecho' => 'no', 'motivo' => 'Ya tenía uno puesto más tarde', 'titulo' => '']; continue; }
    $info = ytTitulo($l['id']);
    if ($info && tgEsTrailer($info['titulo'])) { $res[] = $e + ['hecho' => 'no', 'motivo' => 'Parece un tráiler, no un tema', 'titulo' => $info['titulo']]; continue; }
    $nota = '';   // del grupo solo el vídeo (título del tema y juego): lo que escribe la gente alrededor no se guarda
    $ok = retosTx(function (&$d) use ($pl, $dia, $key, $l, $info, $nota, $cuando, $m) {
      if (!isset($d['playlists'][$pl['id']])) return null;
      $p = &$d['playlists'][$pl['id']];
      $prev = $p['aportes'][$dia][$key] ?? null;
      if ($prev && strtotime($prev['fecha'] ?? '') > $cuando) return null;
      $p['aportes'][$dia][$key] = ['yt' => $l['id'], 'url' => mb_substr($l['url'], 0, 300), 'titulo' => $info['titulo'] ?? '', 'canal' => $info['canal'] ?? '',
        'nota' => $nota, 'fecha' => date('c', $cuando), 'via' => 'telegram', 'tgMsg' => $m['msgId'] ?? null];
      return $prev ?: true;
    });
    if (!$ok) { $res[] = $e + ['hecho' => 'no', 'motivo' => 'Ya tenía uno puesto más tarde']; continue; }
    if ($key[0] !== '@' && $dia === diaReto($pl)) leerAvisoClave($key, "pl:{$pl['id']}:$dia");
    $rep = temaRepetido($l['id'], $info['titulo'] ?? '', $pl['id'], $dia, $key);
    $res[] = $e + ['hecho' => is_array($ok) ? 'cambiado' : 'puesto', 'titulo' => $info['titulo'] ?? '', 'antes' => is_array($ok) ? ($ok['titulo'] ?? $ok['yt'] ?? '') : null]
      + ($rep ? ['repetido' => $rep, 'aviso' => 'El tema que acabas de proponer ya ha sido utilizado en el día "' . $rep['dia'] . '" del evento "' . $rep['evento'] . '" para la sensación "' . $rep['frase'] . '"'] : []);
  }
  return $res;
}


// ── Sesión (web) o token (apps) ────────────────────────────────────────────────
$ME = null; $VIA = null;
if ($TOKEN !== '') {
  $t = tokens(); $h = hash('sha256', $TOKEN);
  if (isset($t[$h]) && isset(users()[$t[$h]['user']])) { $ME = $t[$h]['user']; $VIA = 'token'; }
} else {
  session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 90, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')]);
  ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 90));
  session_name($SESSION);
  @session_start();
  $u = $_SESSION['user'] ?? null;
  $usu = $u ? (users()[$u] ?? null) : null;
  // si la contraseña se restableció después de entrar en este navegador, esa sesión ya no vale
  if ($usu && !empty($usu['pwAt']) && (int)($_SESSION['at'] ?? 0) < strtotime($usu['pwAt'])) { $_SESSION = []; $usu = null; }
  if ($usu) { $ME = $u; $VIA = 'session'; }
}
// Los cambios hechos con la cookie de sesión exigen una cabecera propia: así otra web no puede
// provocarlos desde el navegador de alguien que tenga la sesión abierta.
if ($IS_POST && $TOKEN === '' && ($_SERVER['HTTP_X_GV'] ?? '') === '') out(['error' => 'Petición no válida'], 400);

function requireUser() {
  global $ME;
  if (!$ME) out(['error' => 'No has iniciado sesión'], 401);
  if (session_status() === PHP_SESSION_ACTIVE) session_write_close();   // no bloquear otras peticiones del mismo usuario
  return $ME;
}
function newToken($user, $device) {
  global $DIR; ensureDirs();
  $tok = bin2hex(random_bytes(24));
  $t = tokens();
  // como mucho 12 dispositivos por persona: se caducan los más antiguos
  $mine = array_filter($t, function ($x) use ($user) { return $x['user'] === $user; });
  if (count($mine) >= 12) { uasort($mine, function ($a, $b) { return strcmp($a['last'] ?? '', $b['last'] ?? ''); }); foreach (array_slice(array_keys($mine), 0, count($mine) - 11) as $k) unset($t[$k]); }
  $t[hash('sha256', $tok)] = ['user' => $user, 'device' => mb_substr((string)$device, 0, 60), 'created' => date('c'), 'last' => date('c')];
  writeJson("$DIR/tokens.json", $t);
  return $tok;
}

// ── Perfiles ───────────────────────────────────────────────────────────────────
function privacyOf($p) {
  $d = ['precios' => true, 'comentarios' => true, 'deseos' => true];   // por defecto se ve todo
  foreach ($d as $k => $_) if (isset($p['privacy'][$k])) $d[$k] = (bool)$p['privacy'][$k];
  return $d;
}
function publicUser($name, $info, $prof) {
  $p = $prof[$name] ?? [];
  return ['user' => $name, 'display' => $info['display'] ?? $name, 'avatar' => $p['avatar'] ?? null, 'bio' => $p['bio'] ?? ''];
}
function meInfo($name) {
  global $SHARED;
  $all = users(); $prof = profiles();
  $c = readJson(collFile($name), null);
  return publicUser($name, $all[$name] ?? [], $prof) + [
    'privacy' => privacyOf($prof[$name] ?? []),
    'rev' => (int)($c['rev'] ?? 0), 'updatedAt' => $c['updatedAt'] ?? null,
    'creditos' => $SHARED, 'admin' => isAdmin($name), 'claimable' => claimableFor($name),
  ];
}
// Perfiles por reclamar que el administrador ha dejado sugeridos para esta persona
function claimableFor($name) {
  $res = [];
  foreach (pendings() as $id => $p) if (($p['suggest'] ?? null) === $name) {
    $c = readJson(collFile($id), null);
    $res[] = ['id' => $id, 'display' => $p['display'] ?? $id] + counts($c ?: []) + resumenPerfil($c);
  }
  return $res;
}
// Qué consolas (y cuántos juegos en cada una) y qué títulos hay en un perfil de la tabla: la bienvenida
// las deja marcadas y no vuelve a ofrecer esos juegos desde Créditos Finales
function resumenPerfil($c) {
  $d = $c['data'] ?? $c ?? [];
  $n = []; foreach (($d['juegos'] ?? []) as $j) $n[$j['plataformaId'] ?? 0] = ($n[$j['plataformaId'] ?? 0] ?? 0) + 1;
  $cons = []; foreach (($d['plataformas'] ?? []) as $p) $cons[] = ['n' => $p['nombre'] ?? '', 'j' => $n[$p['id']] ?? 0];
  $tit = []; foreach (($d['juegos'] ?? []) as $j) $tit[] = $j['nombre'] ?? '';
  return ['consolas' => $cons, 'titulos' => $tit];
}

// ── Colecciones ────────────────────────────────────────────────────────────────
function shareableImg($s) {
  return is_string($s) && (preg_match('#^https?://#i', $s) || strncmp($s, './consolas/', 11) === 0);
}
function imgs($raw) {
  $a = is_array($raw) ? $raw : json_decode((string)$raw, true);
  if (!is_array($a)) return [];
  return array_values(array_filter($a, 'shareableImg'));
}
// Lo que ven los demás: sin precios / comentarios / deseos si el dueño lo ha ocultado, y sin datos internos
function filtered($data, $priv) {
  $res = ['plataformas' => [], 'juegos' => [], 'accesorios' => [], 'deseos' => []];
  $drop = ['ventasJson', 'tituloIngles', 'hltbFetched', 'ventasFetched', 'createdAt', 'updatedAt'];
  $money = ['precio', 'precioEstimado'];
  $notes = ['comentarios', 'notas'];
  foreach ($res as $t => $_) {
    if ($t === 'deseos' && !$priv['deseos']) continue;
    foreach (($data[$t] ?? []) as $row) {
      if (!is_array($row)) continue;
      foreach ($drop as $k) unset($row[$k]);
      if (!$priv['precios']) foreach ($money as $k) unset($row[$k]);
      if (!$priv['comentarios']) foreach ($notes as $k) unset($row[$k]);
      $row['imagenes'] = imgs($row['imagenes'] ?? []);
      $res[$t][] = $row;
    }
  }
  return $res;
}
function counts($c) {
  $d = $c['data'] ?? [];
  $uds = 0; foreach (($d['juegos'] ?? []) as $j) $uds += max(1, (int)($j['unidades'] ?? 1));
  return ['juegos' => count($d['juegos'] ?? []), 'unidades' => $uds, 'plataformas' => count($d['plataformas'] ?? [])];
}

// ── Créditos Finales ───────────────────────────────────────────────────────────
function creditosDe($u) {
  global $SHARED, $CRED;
  if (!$SHARED || !validName($u)) return null;
  $db = readJson("$CRED/data/u_$u.json", null);
  if (!$db) return [];
  $res = [];
  foreach (($db['years'] ?? []) as $year => $y) {
    foreach (($y['games'] ?? []) as $g) {
      if (!is_array($g) || empty($g['title'])) continue;
      $res[] = ['t' => $g['title'], 'y' => (int)$year, 'e' => 'terminado', 'r' => $g['rating'] ?? null, 'h' => $g['hours'] ?? null, 'sid' => $g['sourceId'] ?? null,
        'd' => $g['date'] ?? null, 'x' => !empty($g['replayed']), 'c' => $g['comment'] ?? '', 's' => $g['song']['title'] ?? null,
        // la carátula que tiene en Créditos Finales (sus fotos locales van relativas a /creditos/)
        'i' => !empty($g['image']) ? (preg_match('#^https?://#', $g['image']) ? $g['image'] : baseUrl() . '../creditos/' . ltrim($g['image'], '/')) : null];
    }
    foreach (['enCurso' => 'jugando', 'pendientes' => 'pendiente', 'abandonados' => 'abandonado', 'retomar' => 'retomar'] as $k => $estado) {
      foreach (($y['lists'][$k] ?? []) as $g) {
        $t = is_array($g) ? ($g['title'] ?? '') : (string)$g;
        if ($t !== '') $res[] = ['t' => $t, 'y' => (int)$year, 'e' => $estado];
      }
    }
  }
  return $res;
}
// Suma una colección a otra: las consolas con el mismo nombre se juntan; ids nuevos para lo que llega
function normName($s) { $s = strtolower(trim((string)$s)); $s = preg_replace('/^(nintendo|sony|sega|microsoft)\s+/', '', $s); return preg_replace('/[^a-z0-9]+/', '', $s); }
function mergeColl($mine, $src) {
  foreach (['plataformas', 'juegos', 'deseos', 'accesorios'] as $t) if (!isset($mine[$t]) || !is_array($mine[$t])) $mine[$t] = [];
  $max = function ($rows) { $m = 0; foreach ($rows as $r) $m = max($m, (int)($r['id'] ?? 0)); return $m; };
  $byName = []; foreach ($mine['plataformas'] as $p) $byName[normName($p['nombre'] ?? '')] = $p['id'];
  $mapP = []; $nextP = $max($mine['plataformas']);
  foreach (($src['plataformas'] ?? []) as $p) {
    $k = normName($p['nombre'] ?? '');
    if (isset($byName[$k])) { $mapP[$p['id']] = $byName[$k]; continue; }
    $p['id'] = $mapP[$p['id']] = $byName[$k] = ++$nextP; $mine['plataformas'][] = $p;
  }
  foreach (['juegos', 'accesorios'] as $t) { $n = $max($mine[$t]);
    foreach (($src[$t] ?? []) as $r) { if (!isset($mapP[$r['plataformaId'] ?? 0])) continue; $r['plataformaId'] = $mapP[$r['plataformaId']]; $r['id'] = ++$n; $mine[$t][] = $r; } }
  $n = $max($mine['deseos']); foreach (($src['deseos'] ?? []) as $r) { $r['id'] = ++$n; $mine['deseos'][] = $r; }
  return $mine;
}
function baseUrl() {
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
  return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $dir . '/';
}

switch ($action) {
  case 'ping':
    out(['gamevault' => true, 'api' => 2, 'creditos' => $SHARED, 'needsInvite' => $INVITE !== '']);

  case 'me':
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
    if (is_dir($DIR)) { try { weeklyBackup(); } catch (Throwable $e) {} }
    if (!$ME) out(['user' => null, 'creditos' => $SHARED, 'needsInvite' => $INVITE !== '']);
    out(meInfo($ME));

  case 'register':
    $b = body();
    $disp = trim((string)($b['user'] ?? '')); $u = strtolower($disp); $p = (string)($b['pass'] ?? '');
    if (!validName($u)) out(['error' => 'Usuario: de 3 a 20 caracteres, solo letras, números, - y _'], 400);
    if (strlen($p) < 6) out(['error' => 'La contraseña debe tener al menos 6 caracteres'], 400);
    if ($INVITE !== '' && !hash_equals($INVITE, trim((string)($b['invite'] ?? '')))) { sleep(1); out(['error' => 'Código de invitación incorrecto'], 403); }
    ensureDirs();
    $all = users();
    if (isset($all[$u])) out(['error' => 'Ese usuario ya existe'], 409);
    $all[$u] = ['hash' => password_hash($p, PASSWORD_DEFAULT), 'display' => $disp, 'created' => date('c'), 'public' => false];
    if (!saveUsers($all)) out(['error' => 'No se pudo escribir en el servidor (¿permisos de data/?)'], 500);
    // cuentas compartidas: Créditos Finales espera que cada cuenta tenga su lista (vacía al nacer)
    if ($SHARED && !is_file("$CRED/data/u_$u.json")) writeJson("$CRED/data/u_$u.json", ['version' => 1, 'years' => new stdClass()]);
    $tok = null;
    if (!empty($b['token'])) $tok = newToken($u, $b['device'] ?? '');
    else { @session_regenerate_id(true); $_SESSION['user'] = $u; $_SESSION['at'] = time(); }
    out(meInfo($u) + ($tok ? ['token' => $tok] : []));

  case 'login':
    $b = body();
    $u = strtolower(trim((string)($b['user'] ?? ''))); $p = (string)($b['pass'] ?? '');
    $all = users();
    if (!isset($all[$u]) || !password_verify($p, (string)($all[$u]['hash'] ?? ''))) { sleep(1); out(['error' => 'Usuario o contraseña incorrectos'], 401); }
    $tok = null;
    if (!empty($b['token'])) $tok = newToken($u, $b['device'] ?? '');
    else { @session_regenerate_id(true); $_SESSION['user'] = $u; $_SESSION['at'] = time(); }
    out(meInfo($u) + ($tok ? ['token' => $tok] : []));

  case 'logout':
    if ($TOKEN !== '') { $t = tokens(); unset($t[hash('sha256', $TOKEN)]); writeJson("$DIR/tokens.json", $t); }
    elseif (session_status() === PHP_SESSION_ACTIVE) { $_SESSION = []; @session_destroy(); }
    out(['ok' => true]);

  case 'password':
    $u = requireUser(); $b = body(); $all = users();
    if (!password_verify((string)($b['old'] ?? ''), (string)$all[$u]['hash'])) { sleep(1); out(['error' => 'La contraseña actual no es correcta'], 403); }
    if (strlen((string)($b['new'] ?? '')) < 6) out(['error' => 'La nueva contraseña debe tener al menos 6 caracteres'], 400);
    $all[$u]['hash'] = password_hash((string)$b['new'], PASSWORD_DEFAULT);
    saveUsers($all);
    out(['ok' => true]);

  // ── Restablecer la contraseña (sin correo): la persona lo pide, el administrador crea un enlace de un solo uso
  //    (24 h) y se lo manda por Telegram/WhatsApp; con él pone una contraseña nueva. data/resets.json guarda las
  //    peticiones y la huella (sha256) de cada enlace, nunca el enlace.
  case 'reset_pedir': // POST {user, nota?} — sin sesión
    $b = body(); $u = strtolower(trim((string)($b['user'] ?? ''))); $all = users();
    if (!isset($all[$u])) { sleep(1); out(['error' => 'No hay ninguna cuenta con ese usuario. Revisa cómo lo escribiste (o pregunta al administrador).'], 404); }
    $nota = txt($b['nota'] ?? '', 200);
    $nuevo = jsonTx(resetsFile(), function (&$r) use ($u, $nota) {
      $r['peticiones'] = array_values(array_filter($r['peticiones'] ?? [], function ($p) { return strtotime($p['fecha']) > time() - 30 * 86400; }));
      foreach ($r['peticiones'] as &$p) if ($p['user'] === $u && $p['estado'] === 'pendiente') {
        if (strtotime($p['fecha']) > time() - 600) return false;          // ya lo pidió hace nada: no se repite el aviso
        $p['fecha'] = date('c'); $p['nota'] = $nota ?: ($p['nota'] ?? ''); return true;
      }
      unset($p);
      if (count(array_filter($r['peticiones'], function ($p) { return strtotime($p['fecha']) > time() - 3600; })) >= 20) return null;   // freno
      $r['peticiones'][] = ['id' => bin2hex(random_bytes(5)), 'user' => $u, 'fecha' => date('c'), 'nota' => $nota, 'estado' => 'pendiente'];
      return true;
    });
    if ($nuevo === null) out(['error' => 'Demasiadas peticiones; prueba dentro de un rato'], 429);
    if ($nuevo) foreach ((array)($cfg['admins'] ?? ['soiber']) as $adm)
      notify($adm, 'reset', $u, ($all[$u]['display'] ?? $u) . ' ha olvidado su contraseña' . ($nota !== '' ? ': «' . $nota . '»' : ''), ['link' => '/comunidad?reset=' . $u]);
    out(['ok' => true]);

  case 'reset_lista': // GET (admin) — peticiones pendientes y enlaces sin usar
    $me = requireUser(); if (!isAdmin($me)) out(['error' => 'Solo para administradores'], 403);
    $r = readJson(resetsFile(), []); $all = users();
    $pet = array_values(array_filter($r['peticiones'] ?? [], function ($p) { return $p['estado'] === 'pendiente'; }));
    foreach ($pet as &$p) $p['display'] = $all[$p['user']]['display'] ?? $p['user'];
    unset($p);
    $enl = [];
    foreach (($r['enlaces'] ?? []) as $h => $e) if (strtotime($e['caduca']) > time()) $enl[] = ['id' => substr($h, 0, 12), 'user' => $e['user'], 'display' => $all[$e['user']]['display'] ?? $e['user'], 'creado' => $e['creado'], 'caduca' => $e['caduca']];
    $cuentas = []; foreach ($all as $k => $v) $cuentas[] = ['user' => $k, 'display' => $v['display'] ?? $k];
    usort($cuentas, function ($a, $b) { return strcasecmp($a['display'], $b['display']); });
    out(['peticiones' => $pet, 'enlaces' => $enl, 'cuentas' => $cuentas]);

  case 'reset_enlace': // POST (admin) {user} — crea el enlace (anula los anteriores de esa persona); se devuelve una sola vez
    $me = requireUser(); if (!isAdmin($me)) out(['error' => 'Solo para administradores'], 403);
    $b = body(); $u = strtolower(trim((string)($b['user'] ?? ''))); $all = users();
    if (!isset($all[$u])) out(['error' => 'Esa cuenta no existe'], 404);
    $tok = bin2hex(random_bytes(24));
    $caduca = date('c', time() + 24 * 3600);
    jsonTx(resetsFile(), function (&$r) use ($u, $tok, $caduca, $me) {
      foreach (($r['enlaces'] ?? []) as $h => $e) if ($e['user'] === $u || strtotime($e['caduca']) < time()) unset($r['enlaces'][$h]);
      $r['enlaces'][hash('sha256', $tok)] = ['user' => $u, 'creado' => date('c'), 'caduca' => $caduca, 'por' => $me];
      if (!empty($r['peticiones'])) foreach ($r['peticiones'] as &$p) if ($p['user'] === $u && $p['estado'] === 'pendiente') { $p['estado'] = 'enlace'; $p['atendida'] = date('c'); }
      unset($p);
    });
    out(['ok' => true, 'link' => baseUrl() . '#/restablecer/' . $tok, 'user' => $u, 'display' => $all[$u]['display'] ?? $u, 'caduca' => $caduca]);

  case 'reset_anular': // POST (admin) {id?} anula un enlace | {peticion} descarta una petición
    $me = requireUser(); if (!isAdmin($me)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    jsonTx(resetsFile(), function (&$r) use ($b) {
      if (!empty($b['id'])) foreach (($r['enlaces'] ?? []) as $h => $e) if (substr($h, 0, 12) === (string)$b['id']) unset($r['enlaces'][$h]);
      if (!empty($b['peticion']) && !empty($r['peticiones'])) { foreach ($r['peticiones'] as &$p) if ($p['id'] === (string)$b['peticion']) { $p['estado'] = 'descartada'; $p['atendida'] = date('c'); } unset($p); }
    });
    out(['ok' => true]);

  case 'reset_info': // GET {t} — ¿vale este enlace? (para la pantalla de poner la contraseña nueva)
    $e = resetEnlace((string)($_GET['t'] ?? ''));
    if (!$e) { sleep(1); out(['error' => 'Este enlace no vale: ya se usó, caducó (duran 24 horas) o no está completo. Pide otro al administrador.'], 404); }
    $all = users();
    out(['user' => $e['user'], 'display' => $all[$e['user']]['display'] ?? $e['user'], 'caduca' => $e['caduca']]);

  case 'reset_cambiar': // POST {t, pass} — pone la contraseña nueva; el enlace se gasta y se cierran las sesiones de los aparatos
    $b = body(); $t = (string)($b['t'] ?? ''); $p = (string)($b['pass'] ?? '');
    $e = resetEnlace($t);
    if (!$e) { sleep(1); out(['error' => 'Este enlace no vale: ya se usó, caducó (duran 24 horas) o no está completo. Pide otro al administrador.'], 404); }
    if (strlen($p) < 6) out(['error' => 'La contraseña debe tener al menos 6 caracteres'], 400);
    $u = $e['user']; $all = users();
    if (!isset($all[$u])) out(['error' => 'Esa cuenta ya no existe'], 404);
    // el enlace se gasta primero (si dos pestañas lo usan a la vez, solo vale una)
    $gastado = jsonTx(resetsFile(), function (&$r) use ($t) { $h = hash('sha256', $t); if (!isset($r['enlaces'][$h])) return false; unset($r['enlaces'][$h]); return true; });
    if (!$gastado) out(['error' => 'Este enlace ya se ha usado'], 409);
    $all[$u]['hash'] = password_hash($p, PASSWORD_DEFAULT);
    $all[$u]['pwAt'] = date('c');
    if (!saveUsers($all)) out(['error' => 'No se pudo guardar la contraseña'], 500);
    $tk = tokens(); foreach ($tk as $h => $x) if (($x['user'] ?? '') === $u) unset($tk[$h]); writeJson("$DIR/tokens.json", $tk);
    foreach ((array)($cfg['admins'] ?? ['soiber']) as $adm) notify($adm, 'reset', $u, ($all[$u]['display'] ?? $u) . ' ya ha puesto su contraseña nueva');
    out(['ok' => true, 'user' => $u]);

  case 'profile':   // POST {privacy:{precios,comentarios,deseos}, bio, avatar}
    $u = requireUser(); $b = body(); ensureDirs();
    $prof = profiles(); $p = $prof[$u] ?? [];
    if (isset($b['privacy']) && is_array($b['privacy'])) {
      $cur = privacyOf($p);
      foreach ($cur as $k => $_) if (array_key_exists($k, $b['privacy'])) $cur[$k] = (bool)$b['privacy'][$k];
      $p['privacy'] = $cur;
    }
    if (array_key_exists('bio', $b)) $p['bio'] = mb_substr(trim((string)$b['bio']), 0, 160);
    if (array_key_exists('avatar', $b)) {
      $a = $b['avatar'];
      // solo se acepta una foto subida por esta misma persona (o ninguna)
      $p['avatar'] = (is_string($a) && preg_match('#^uploads/' . preg_quote($u, '#') . '/[a-f0-9]{40}\.(jpg|png|webp|gif)$#', $a)) ? $a : null;
    }
    $prof[$u] = $p;
    if (!writeJson("$DIR/profiles.json", $prof)) out(['error' => 'No se pudo guardar el perfil'], 500);
    out(meInfo($u));

  case 'upload':    // POST con la imagen como cuerpo → {path, url}
    $u = requireUser(); ensureDirs();
    $raw = (string)file_get_contents('php://input');
    if ($raw === '' || strlen($raw) > 6 * 1024 * 1024) out(['error' => 'La imagen está vacía o pesa más de 6 MB'], 413);
    $info = @getimagesizefromstring($raw);
    $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif'][$info[2] ?? 0] ?? null;
    if (!$info || !$ext) out(['error' => 'El fichero no es una imagen válida (JPG, PNG, WebP o GIF)'], 415);
    $d = "$UPLOADS/$u";
    if (!is_dir($d)) @mkdir($d, 0775, true);
    $name = sha1($raw) . '.' . $ext;
    if (!is_file("$d/$name") && file_put_contents("$d/$name", $raw, LOCK_EX) === false) out(['error' => 'No se pudo guardar la imagen'], 500);
    out(['path' => "uploads/$u/$name", 'url' => baseUrl() . "uploads/$u/$name"]);

  case 'collection':
    $u = requireUser();
    $c = readJson(collFile($u), null);
    out(['rev' => (int)($c['rev'] ?? 0), 'updatedAt' => $c['updatedAt'] ?? null, 'device' => $c['device'] ?? null, 'data' => $c['data'] ?? null]);

  case 'save':      // POST {baseRev, data, device, force}
    $u = requireUser(); $b = body(); ensureDirs();
    $data = $b['data'] ?? null;
    if (!is_array($data) || !isset($data['plataformas']) || !is_array($data['plataformas']) || !is_array($data['juegos'] ?? null)) out(['error' => 'Colección no válida'], 400);
    $f = collFile($u);
    $cur = readJson($f, null);
    $rev = (int)($cur['rev'] ?? 0);
    // alguien (otro dispositivo) guardó entre medias → que decida la persona, no se pisa nada
    if (empty($b['force']) && (int)($b['baseRev'] ?? 0) !== $rev) out(['error' => 'conflict', 'rev' => $rev, 'updatedAt' => $cur['updatedAt'] ?? null, 'device' => $cur['device'] ?? null, 'counts' => counts($cur ?: [])], 409);
    $clean = [];
    foreach (['plataformas', 'juegos', 'deseos', 'accesorios'] as $t) $clean[$t] = array_values(array_filter(is_array($data[$t] ?? null) ? $data[$t] : [], 'is_array'));
    if (is_file($f)) @copy($f, "$f.bak");
    $new = ['rev' => $rev + 1, 'updatedAt' => date('c'), 'device' => mb_substr((string)($b['device'] ?? ''), 0, 60), 'data' => $clean];
    if (!writeJson($f, $new, false)) out(['error' => 'No se pudo guardar en el servidor (¿permisos de data/?)'], 500);
    out(['ok' => true, 'rev' => $new['rev'], 'updatedAt' => $new['updatedAt']]);

  case 'users':     // la gente: cualquiera con cuenta ve a los demás
    requireUser();
    $prof = profiles(); $res = [];
    foreach (users() as $name => $info) {
      $c = readJson(collFile($name), null);
      $row = publicUser($name, $info, $prof) + counts($c ?: []) + ['updatedAt' => $c['updatedAt'] ?? null];
      if ($SHARED) { $n = 0; foreach ((creditosDe($name) ?: []) as $g) if ($g['e'] === 'terminado') $n++; $row['terminados'] = $n; }
      $res[] = $row;
    }
    usort($res, function ($a, $b) { return strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? '')); });
    foreach (pendings() as $id => $p) {
      $c = readJson(collFile($id), null);
      $res[] = ['user' => $id, 'display' => $p['display'] ?? $id, 'avatar' => null, 'bio' => '', 'pending' => true] + counts($c ?: []) + ['updatedAt' => $c['updatedAt'] ?? null];
    }
    out($res);

  case 'view':      // la colección de alguien, solo lectura
    requireUser();
    $u = strtolower(trim((string)($_GET['u'] ?? ''))); $all = users();
    if (isPendingId($u)) {
      $p = pendings()[$u]; $c = readJson(collFile($u), null);
      $priv = privacyOf([]);
      out(['user' => $u, 'display' => $p['display'] ?? $u, 'avatar' => null, 'bio' => 'Todavía no tiene cuenta: estos juegos se cargaron de una tabla compartida.',
        'pending' => true, 'privacy' => $priv, 'updatedAt' => $c['updatedAt'] ?? null, 'data' => filtered($c['data'] ?? [], $priv), 'creditos' => null]);
    }
    if (!validName($u) || !isset($all[$u])) out(['error' => 'Ese usuario no existe'], 404);
    $prof = profiles(); $priv = privacyOf($prof[$u] ?? []);
    $c = readJson(collFile($u), null);
    out(publicUser($u, $all[$u], $prof) + ['privacy' => $priv, 'updatedAt' => $c['updatedAt'] ?? null,
      'data' => filtered($c['data'] ?? [], $priv), 'creditos' => creditosDe($u)]);

  case 'loans':     // zona de préstamos: los juegos de todos, en pequeño
    requireUser();
    $prof = profiles(); $res = [];
    $gente = [];
    foreach (users() as $name => $info) $gente[$name] = publicUser($name, $info, $prof);
    foreach (pendings() as $id => $p) $gente[$id] = ['user' => $id, 'display' => $p['display'] ?? $id, 'avatar' => null, 'bio' => '', 'pending' => true];
    foreach ($gente as $name => $pub) {
      $c = readJson(collFile($name), null);
      $d = $c['data'] ?? null;
      if (!$d || empty($d['juegos'])) continue;
      $plat = [];
      foreach (($d['plataformas'] ?? []) as $p) $plat[$p['id'] ?? 0] = $p['nombre'] ?? '';
      $js = [];
      foreach ($d['juegos'] as $j) {
        $im = imgs($j['imagenes'] ?? []);
        $js[] = ['id' => $j['id'] ?? null, 'n' => $j['nombre'] ?? '', 'p' => $plat[$j['plataformaId'] ?? 0] ?? '', 'e' => $j['estado'] ?? null,
          'u' => max(1, (int)($j['unidades'] ?? 1)), 'a' => $j['prestadoA'] ?? null, 'au' => $j['prestadoUsuario'] ?? null,
          'f' => $j['fechaPrestamo'] ?? null, 'i' => $im[0] ?? null];
      }
      $res[] = $pub + ['juegos' => $js];
    }
    out($res);

  case 'creditos':
    requireUser();
    $u = strtolower(trim((string)($_GET['u'] ?? $ME)));
    if (!$SHARED) out(['disponible' => false, 'juegos' => []]);
    out(['disponible' => true, 'url' => baseUrl() . '../creditos/', 'juegos' => creditosDe($u) ?: []]);

  /* ---------- peticiones de préstamo: «¿me lo dejas?» ---------- */
  case 'requests':  // GET → { recibidas: pendientes para mí, enviadas: las mías (últimos 60 días) }
    $u = requireUser(); $prof = profiles(); $all = users();
    $pend = pendings();
    $pub = function ($n) use ($all, $prof, $pend) {
      if (isset($all[$n])) return publicUser($n, $all[$n], $prof);
      if (isset($pend[$n])) return ['user' => $n, 'display' => $pend[$n]['display'] ?? $n, 'pending' => true];
      return ['user' => $n, 'display' => $n];
    };
    $rec = []; $env = []; $lim = date('c', time() - 60 * 86400);
    foreach (reqs() as $r) {
      if ($r['to'] === $u && $r['estado'] === 'pendiente') $rec[] = $r + ['quien' => $pub($r['from'])];
      if ($r['from'] === $u && ($r['estado'] === 'pendiente' || ($r['answered'] ?? '') >= $lim)) $env[] = $r + ['quien' => $pub($r['to'])];
    }
    out(['recibidas' => array_reverse($rec), 'enviadas' => array_reverse($env)]);

  case 'req_create': // POST {owner, id, nombre, msg}
    $u = requireUser(); $b = body();
    $to = strtolower((string)($b['owner'] ?? '')); $jid = (int)($b['id'] ?? 0);
    if ($to === $u) out(['error' => 'Ese juego ya es tuyo'], 400);
    // a quien aún no tiene cuenta también se le puede pedir: le llegará cuando reclame su colección
    if (!isPendingId($to) && !isset(users()[$to])) out(['error' => 'Esa persona no existe'], 404);
    $j = null; foreach ((readJson(collFile($to), null)['data']['juegos'] ?? []) as $x) if ((int)($x['id'] ?? 0) === $jid) $j = $x;
    if (!$j) out(['error' => 'Ese juego ya no está en su colección'], 404);
    if (!empty($j['prestadoA'])) out(['error' => 'Ahora mismo lo tiene otra persona'], 409);
    $res = null;
    reqTx(function (&$l) use ($u, $to, $jid, $j, $b, &$res) {
      foreach ($l as $r) if ($r['from'] === $u && $r['to'] === $to && $r['juegoId'] === $jid && $r['estado'] === 'pendiente') { $res = $r; return; }
      $res = ['id' => bin2hex(random_bytes(6)), 'from' => $u, 'to' => $to, 'juegoId' => $jid, 'nombre' => (string)($j['nombre'] ?? ''),
        'msg' => mb_substr(trim((string)($b['msg'] ?? '')), 0, 300), 'created' => date('c'), 'estado' => 'pendiente'];
      $l[] = $res;
    });
    $disp = users()[$u]['display'] ?? $u;
    if (($res['created'] ?? '') >= date('c', time() - 5)) notify($to, 'peticion', $u, "$disp te pide «{$res['nombre']}»" . ($res['msg'] ? ": «{$res['msg']}»" : ''), ['juegoId' => $jid, 'nombre' => $res['nombre']]);
    out($res);

  case 'req_answer': // POST {id, accept} — solo el dueño del juego
  case 'req_cancel': // POST {id} — solo quien lo pidió
    $u = requireUser(); $b = body(); $id = (string)($b['id'] ?? ''); $res = null; $err = null;
    reqTx(function (&$l) use ($u, $id, $b, $action, &$res, &$err) {
      foreach ($l as $k => $r) if ($r['id'] === $id) {
        if ($action === 'req_answer' && $r['to'] !== $u) { $err = 'Esa petición no es para ti'; return; }
        if ($action === 'req_cancel' && $r['from'] !== $u) { $err = 'Esa petición no es tuya'; return; }
        $l[$k]['estado'] = $action === 'req_cancel' ? 'cancelada' : (!empty($b['accept']) ? 'aceptada' : 'rechazada');
        $l[$k]['answered'] = date('c'); $res = $l[$k]; return;
      }
      $err = 'Esa petición ya no existe';
    });
    if ($err) out(['error' => $err], 404);
    if ($action === 'req_answer') {
      $disp = users()[$u]['display'] ?? $u;
      notify($res['from'], $res['estado'] === 'aceptada' ? 'aceptada' : 'rechazada', $u,
        $res['estado'] === 'aceptada' ? "¡$disp te deja «{$res['nombre']}»!" : "$disp ahora no puede dejarte «{$res['nombre']}»", ['juegoId' => $res['juegoId'], 'nombre' => $res['nombre']]);
    }
    out($res);

  /* ---------- avisos ---------- */
  case 'notifs':    // GET → { avisos: [...], sinLeer: n }
    $u = requireUser(); $all = users(); $prof = profiles();
    try { avisosRetos($u); } catch (Throwable $e) {}
    $l = array_reverse(readJson("$DIR/notifs.json", [])[$u] ?? []);
    foreach ($l as $k => $n) $l[$k]['quien'] = isset($all[$n['de']]) ? publicUser($n['de'], $all[$n['de']], $prof) : ['user' => $n['de'], 'display' => $n['de']];
    out(['avisos' => $l, 'sinLeer' => count(array_filter($l, function ($n) { return empty($n['leida']); }))]);

  case 'notifs_read': // POST {ids?} — sin ids, todas
    $u = requireUser(); $b = body(); $ids = isset($b['ids']) ? (array)$b['ids'] : null;
    jsonTx("$DIR/notifs.json", function (&$d) use ($u, $ids) {
      foreach (($d[$u] ?? []) as $k => $n) if ($ids === null || in_array($n['id'], $ids, true)) $d[$u][$k]['leida'] = true;
    });
    out(['ok' => true]);

  case 'remind':    // POST {to, id, msg}: el dueño recuerda a quien tiene su juego que se lo devuelva
    $u = requireUser(); $b = body();
    $to = strtolower((string)($b['to'] ?? '')); $jid = (int)($b['id'] ?? 0);
    $j = null; foreach ((readJson(collFile($u), null)['data']['juegos'] ?? []) as $x) if ((int)($x['id'] ?? 0) === $jid) $j = $x;
    if (!$j || ($j['prestadoUsuario'] ?? null) !== $to) out(['error' => 'Ese juego no lo tiene esa persona (¿está sincronizado?)'], 400);
    $clave = "$u|$jid"; $ya = false;
    jsonTx("$DIR/reminders.json", function (&$d) use ($clave, &$ya) {
      if (($d[$clave] ?? 0) > time() - 3 * 86400) { $ya = true; return; }
      $d[$clave] = time();
    });
    if ($ya) out(['error' => 'Ya se lo recordaste hace menos de 3 días'], 429);
    $disp = users()[$u]['display'] ?? $u;
    $desde = !empty($j['fechaPrestamo']) ? ' (desde el ' . implode('/', array_reverse(explode('-', $j['fechaPrestamo']))) . ')' : '';
    $msg = mb_substr(trim((string)($b['msg'] ?? '')), 0, 300);
    notify($to, 'recordatorio', $u, "$disp te recuerda que tienes su «{$j['nombre']}»$desde" . ($msg ? ": «{$msg}»" : ''), ['juegoId' => $jid, 'nombre' => $j['nombre']]);
    out(['ok' => true]);

  /* ---------- copias de seguridad (administradores) ---------- */
  case 'backups':
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $f = backupDir() . '/ultima.txt';
    out(['copias' => listBackups(), 'ultima' => is_file($f) ? date('c', (int)file_get_contents($f)) : null, 'carpeta' => str_replace('\\', '/', realpath(backupDir()) ?: backupDir())]);

  case 'backup_now':
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $n = makeBackup('a mano');
    if (!$n) out(['error' => 'No se pudo escribir la copia en data/backups'], 500);
    out(['ok' => true, 'nombre' => $n, 'copias' => listBackups()]);

  case 'backup_get':  // descarga de una copia (administradores)
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $n = basename((string)($_GET['n'] ?? ''));
    $f = backupDir() . '/' . $n;
    if (!preg_match('/^gamevault-[\d-]+\.json(\.gz)?$/', $n) || !is_file($f)) out(['error' => 'No existe esa copia'], 404);
    header_remove('Content-Type');
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . $n . '"');
    header('Content-Length: ' . filesize($f));
    readfile($f); exit;

  case 'pending':   // administradores: perfiles por reclamar con su enlace para mandárselo a cada uno
    $u = requireUser();
    if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $res = [];
    foreach (pendings() as $id => $p) {
      $c = readJson(collFile($id), null);
      $res[] = ['id' => $id, 'display' => $p['display'] ?? $id, 'suggest' => $p['suggest'] ?? null,
        'link' => baseUrl() . '#/reclamar/' . rawurlencode(substr($id, 1)) . '/' . ($p['code'] ?? '')] + counts($c ?: []);
    }
    out($res);

  case 'claiminfo': // GET id, code → a quién corresponde el enlace (sin tocar nada)
    requireUser();
    $id = '~' . preg_replace('/[^a-z0-9-]/', '', strtolower((string)($_GET['id'] ?? '')));
    $all = pendings();
    if (!isset($all[$id])) out(['error' => 'Este perfil ya se ha reclamado o no existe'], 404);
    $p = $all[$id];
    $ok = ($p['suggest'] ?? null) === $ME || hash_equals((string)($p['code'] ?? ''), (string)($_GET['code'] ?? ''));
    if (!$ok) out(['error' => 'El enlace no es válido'], 403);
    $c = readJson(collFile($id), null);
    out(['id' => $id, 'display' => $p['display'] ?? $id, 'esPara' => ($p['suggest'] ?? null) === $ME,
      'admin' => isAdmin($ME) && ($p['suggest'] ?? null) !== $ME] + counts($c ?: []) + resumenPerfil($c));

  case 'claim':     // POST {id, code}: la colección del perfil pasa a ser mía (se suma a la que tenga)
    $u = requireUser(); $b = body();
    $id = (string)($b['id'] ?? ''); if ($id !== '' && $id[0] !== '~') $id = '~' . $id;
    $all = pendings();
    if (!isset($all[$id])) out(['error' => 'Este perfil ya se ha reclamado o no existe'], 404);
    $p = $all[$id];
    if (($p['suggest'] ?? null) !== $u && !hash_equals((string)($p['code'] ?? ''), (string)($b['code'] ?? ''))) { sleep(1); out(['error' => 'El enlace no es válido'], 403); }
    // el administrador abre los enlaces para probarlos o copiarlos: nunca se le pasan colecciones ajenas por error
    if (isAdmin($u) && ($p['suggest'] ?? null) !== $u) out(['error' => 'Este enlace es para ' . ($p['display'] ?? $id) . ': tiene que abrirlo con su propia cuenta. La tuya de administrador no puede quedarse con su colección.'], 403);
    $src = readJson(collFile($id), null)['data'] ?? [];
    $f = collFile($u); $cur = readJson($f, null);
    $mine = $cur['data'] ?? ['plataformas' => [], 'juegos' => [], 'deseos' => [], 'accesorios' => []];
    $merged = mergeColl($mine, $src);
    if (is_file($f)) @copy($f, "$f.bak");
    $rev = (int)($cur['rev'] ?? 0) + 1;
    if (!writeJson($f, ['rev' => $rev, 'updatedAt' => date('c'), 'device' => 'Perfil reclamado', 'data' => $merged], false)) out(['error' => 'No se pudo guardar'], 500);
    // quien tuviera prestado algo «a este perfil» ahora lo tiene prestado a la cuenta de verdad
    $disp = users()[$u]['display'] ?? $u;
    foreach (glob("$DIR/c_*.json") ?: [] as $cf) {
      $c = readJson($cf, null); $hit = false;
      foreach (($c['data']['juegos'] ?? []) as $k => $j) if (($j['prestadoUsuario'] ?? null) === $id) { $c['data']['juegos'][$k]['prestadoUsuario'] = $u; $c['data']['juegos'][$k]['prestadoA'] = $disp; $hit = true; }
      if ($hit) { $c['rev'] = (int)($c['rev'] ?? 0) + 1; $c['updatedAt'] = date('c'); writeJson($cf, $c, false); }
    }
    unset($all[$id]); writeJson("$DIR/pending.json", $all);
    // las peticiones que le hicieron mientras no tenía cuenta pasan a su cuenta
    if (is_file("$DIR/requests.json")) reqTx(function (&$l) use ($id, $u) { foreach ($l as $k => $r) { if ($r['to'] === $id) $l[$k]['to'] = $u; } });
    if (is_file("$DIR/notifs.json")) jsonTx("$DIR/notifs.json", function (&$d) use ($id, $u) { if (!empty($d[$id])) { $d[$u] = array_slice(array_merge($d[$u] ?? [], $d[$id]), -60); unset($d[$id]); } });
    if (is_file(retosFile())) retosTx(function (&$d) use ($id, $u) {
      foreach ($d['alias'] as $a => $to) if ($to === $id) $d['alias'][$a] = $u;
      foreach ($d['playlists'] as $pk => $pl) foreach (($pl['aportes'] ?? []) as $dia => $l) if (isset($l[$id])) { if (!isset($l[$u])) $d['playlists'][$pk]['aportes'][$dia][$u] = $l[$id]; unset($d['playlists'][$pk]['aportes'][$dia][$id]); }
      foreach ($d['porras'] as $pk => $po) if (isset($po['votos'][$id])) { $d['porras'][$pk]['votos'][$u] = ($po['votos'][$u] ?? []) + $po['votos'][$id]; unset($d['porras'][$pk]['votos'][$id]); }
    });
    @rename(collFile($id), collFile($id) . '.reclamado-por-' . $u);
    out(['ok' => true, 'rev' => $rev] + counts(['data' => $merged]));

  case 'mis_creditos': // GET → los juegos que tengo en Créditos Finales (para ofrecerlos al crear la colección)
    $u = requireUser();
    $l = creditosDe($u);
    out(['juegos' => array_values(array_filter($l ?: [], function ($g) { return in_array($g['e'], ['terminado', 'jugando'], true); }))]);

  /* ---------- retos Switcherino ---------- */
  case 'retos':     // GET → { playlists:[…], porras:[…], admin, alias, gente }
    $u = requireUser(); $d = retosData(); $adm = isAdmin($u);
    $pls = []; foreach ($d['playlists'] as $pl) if ($adm || ($pl['estado'] ?? '') !== 'borrador') $pls[] = playlistVista($pl, $d['alias'], $u, $adm);
    usort($pls, function ($a, $b) { return strcmp((string)($b['inicio'] ?? '9999'), (string)($a['inicio'] ?? '9999')); });
    $pos = []; foreach ($d['porras'] as $po) if ($adm || ($po['estado'] ?? '') !== 'borrador') $pos[] = porraVista($po, $u, $d['alias'], $adm);
    usort($pos, function ($a, $b) { return strcmp((string)($b['fecha'] ?? ''), (string)($a['fecha'] ?? '')); });
    $res = ['playlists' => $pls, 'porras' => $pos, 'admin' => $adm, 'hoy' => hoyMadrid()->format('Y-m-d')];
    if ($adm) {
      $res['alias'] = (object)$d['alias'];
      $g = []; $prof = profiles();
      foreach (users() as $n => $i) $g[] = publicUser($n, $i, $prof);
      foreach (pendings() as $id => $p) $g[] = ['user' => $id, 'display' => $p['display'] ?? $id, 'pending' => true];
      $res['gente'] = $g;
    }
    out($res);

  case 'pl_voto': // POST {pid, dia, key} — mi voto al mejor tema de ese día (key vacío = quitarlo). Se puede cambiar hasta que se cierre.
    $u = requireUser(); $b = body();
    $res = retosTx(function (&$d) use ($b, $u) {
      $pid = (string)($b['pid'] ?? ''); $dia = (int)($b['dia'] ?? 0); $k = (string)($b['key'] ?? '');
      if (!isset($d['playlists'][$pid]) || ($d['playlists'][$pid]['estado'] ?? '') === 'borrador') return ['error' => 'Esa playlist no existe', 'code' => 404];
      $pl = &$d['playlists'][$pid];
      if (($pl['votacion']['estado'] ?? 'abierta') === 'cerrada') return ['error' => 'La votación ya está cerrada', 'code' => 400];
      $hoy = diaReto($pl); $n = count($pl['dias'] ?? []);
      if ($dia < 1 || $dia > $n || ($pl['estado'] ?? '') === 'activo' && $dia > $hoy) return ['error' => 'Ese día aún no ha llegado', 'code' => 400];
      if ($k === '') { unset($pl['votos'][$u][$dia]); if (empty($pl['votos'][$u])) unset($pl['votos'][$u]); return ['ok' => true]; }
      $a = $pl['aportes'][$dia][$k] ?? null;
      if (!$a) return ['error' => 'Ese tema ya no está', 'code' => 400];
      $q = quienRetos($k, $d['alias']);
      if (($q['user'] ?? $q['key'] ?? '') === $u || $k === $u) return ['error' => 'No puedes votar tu propio tema', 'code' => 400];
      $pl['votos'][$u][$dia] = ['k' => $k, 'yt' => $a['yt'] ?? '', 'fecha' => date('c')];
      return ['ok' => true];
    });
    if (!empty($res['error'])) out(['error' => $res['error']], $res['code']);
    out($res);

  case 'pl_votacion': // POST (admin) {pid, abierta} — cerrar o volver a abrir la votación (no se cierra sola)
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    $ok = retosTx(function (&$d) use ($b) {
      $pid = (string)($b['pid'] ?? ''); if (!isset($d['playlists'][$pid])) return false;
      $d['playlists'][$pid]['votacion'] = !empty($b['abierta']) ? ['estado' => 'abierta'] : ['estado' => 'cerrada', 'fecha' => date('c')];
      return true;
    });
    if (!$ok) out(['error' => 'Esa playlist no existe'], 404);
    out(['ok' => true]);

  case 'reto_aporte': // POST {pid, dia, url, titulo?, para?}: mi tema para ese día (url vacía = quitarlo)
    $u = requireUser(); $b = body(); $adm = isAdmin($u);
    $para = trim((string)($b['para'] ?? ''));
    if ($para !== '' && !$adm) out(['error' => 'Solo el administrador puede añadir temas de otros'], 403);
    if ($para !== '' && $para[0] !== '@' && $para[0] !== '~' && !isset(users()[$para])) out(['error' => 'Esa persona no existe'], 400);
    if ($para !== '' && $para[0] === '@') $para = '@' . txt(substr($para, 1), 30);
    $key = $para !== '' ? $para : $u;
    $url = trim((string)($b['url'] ?? '')); $id = null; $info = null;
    if ($url !== '') {
      $id = ytId($url);
      if (!$id) out(['error' => 'Eso no parece un enlace de YouTube'], 400);
      $info = trim((string)($b['titulo'] ?? '')) === '' ? ytTitulo($id) : null;
    }
    $res = retosTx(function (&$d) use ($b, $key, $url, $id, $info, $adm) {
      $pid = (string)($b['pid'] ?? ''); $dia = (int)($b['dia'] ?? 0);
      if (!isset($d['playlists'][$pid])) return ['error' => 'Ese reto no existe', 'code' => 404];
      $pl = &$d['playlists'][$pid];
      if ($dia < 1 || $dia > count($pl['dias'] ?? [])) return ['error' => 'Ese día no existe', 'code' => 400];
      if (!$adm) {
        if (($pl['estado'] ?? '') !== 'activo') return ['error' => 'Este reto no está en marcha', 'code' => 400];
        if ($dia > diaReto($pl)) return ['error' => 'Ese día todavía no ha llegado', 'code' => 400];
      }
      if ($url === '') { unset($pl['aportes'][$dia][$key]); if (empty($pl['aportes'][$dia])) unset($pl['aportes'][$dia]); return ['ok' => true]; }
      $prev = $pl['aportes'][$dia][$key] ?? [];
      $tit = txt($b['titulo'] ?? '', 200);
      if ($tit === '') $tit = $info['titulo'] ?? (($prev['yt'] ?? '') === $id ? ($prev['titulo'] ?? '') : '');
      $pl['aportes'][$dia][$key] = ['yt' => $id, 'url' => mb_substr($url, 0, 300), 'titulo' => $tit, 'canal' => $info['canal'] ?? ($prev['canal'] ?? ''),
        'nota' => txt($b['nota'] ?? ($prev['nota'] ?? ''), 200), 'fecha' => date('c')];
      return ['ok' => true, 'aporte' => $pl['aportes'][$dia][$key]];
    });
    if (!empty($res['error'])) out(['error' => $res['error']], $res['code']);
    if ($key === $u && $url !== '') leerAvisoClave($u, 'pl:' . (string)($b['pid'] ?? '') . ':' . (int)($b['dia'] ?? 0));
    out($res);

  case 'reto_guardar': // POST (admin) {id?, titulo, estacion, inicio, dias:[texto], estado, video, playlist, verFuturas}
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    $dias = []; foreach ((array)($b['dias'] ?? []) as $t) { $t = txt(is_array($t) ? ($t['t'] ?? '') : $t, 600); if ($t !== '') $dias[] = ['t' => $t]; }
    if (!$dias) out(['error' => 'Pon al menos un día'], 400);
    if (count($dias) > 62) out(['error' => 'Como mucho 62 días'], 400);
    $ini = (string)($b['inicio'] ?? '');
    if ($ini !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $ini)) out(['error' => 'Fecha de inicio no válida'], 400);
    $estado = in_array($b['estado'] ?? '', ['borrador', 'activo', 'terminado'], true) ? $b['estado'] : 'borrador';
    if ($estado === 'activo' && $ini === '') out(['error' => 'Para arrancarlo hace falta la fecha de inicio'], 400);
    $pl = retosTx(function (&$d) use ($b, $dias, $ini, $estado, $u) {
      $id = (string)($b['id'] ?? '');
      if ($id === '' || !isset($d['playlists'][$id])) { $id = slugId($b['titulo'] ?? 'playlist'); $d['playlists'][$id] = ['id' => $id, 'creado' => date('c'), 'por' => $u, 'aportes' => []]; }
      $p = &$d['playlists'][$id];
      $p['titulo'] = txt($b['titulo'] ?? '', 80) ?: 'Playlist Switcherino';
      $p['estacion'] = in_array($b['estacion'] ?? '', ['primavera', 'verano', 'otono', 'invierno', 'otra'], true) ? $b['estacion'] : 'otra';
      $p['intro'] = txt($b['intro'] ?? '', 1000);
      $p['inicio'] = $ini; $p['estado'] = $estado; $p['dias'] = $dias;
      $nv = txt($b['video'] ?? '', 300);
      if ($nv !== ($p['video'] ?? '')) $p['videoTitulo'] = ($vid = ytId($nv)) ? (ytTitulo($vid)['titulo'] ?? '') : '';
      $p['video'] = $nv; $p['playlist'] = txt($b['playlist'] ?? '', 300);
      $p['verFuturas'] = !empty($b['verFuturas']);
      // si se quitan días del final, sus temas se quedan guardados por si se vuelven a poner
      return $p;
    });
    $d = retosData();
    out(['ok' => true, 'playlist' => playlistVista($pl, $d['alias'], $u, isAdmin($u))]);

  case 'porra_guardar': // POST (admin) {id?, titulo, fecha, cierre, estado, categorias:[{id?, nombre, puntos, nominados:[{id?, n, sub, img}], ganador}]}
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    $cats = [];
    foreach ((array)($b['categorias'] ?? []) as $c) {
      $noms = [];
      foreach ((array)($c['nominados'] ?? []) as $n) {
        $nn = txt($n['n'] ?? '', 120); if ($nn === '') continue;
        $img = (string)($n['img'] ?? ''); if ($img !== '' && !preg_match('~^https://~', $img)) $img = '';
        $noms[] = ['id' => preg_replace('/[^a-z0-9-]/', '', (string)($n['id'] ?? '')) ?: substr(bin2hex(random_bytes(4)), 0, 8), 'n' => $nn, 'sub' => txt($n['sub'] ?? '', 120), 'img' => mb_substr($img, 0, 400)];
      }
      $nom = txt($c['nombre'] ?? '', 120); if ($nom === '' || !$noms) continue;
      $cid = preg_replace('/[^a-z0-9-]/', '', (string)($c['id'] ?? '')) ?: substr(bin2hex(random_bytes(4)), 0, 8);
      $gan = (string)($c['ganador'] ?? ''); $okG = false; foreach ($noms as $n) if ($n['id'] === $gan) $okG = true;
      $cats[] = ['id' => $cid, 'nombre' => $nom, 'en' => txt($c['en'] ?? '', 120), 'puntos' => max(1, min(10, (int)($c['puntos'] ?? 1))), 'nominados' => $noms, 'ganador' => $okG ? $gan : null];
    }
    if (!$cats) out(['error' => 'Pon al menos una categoría con nominados'], 400);
    $estado = in_array($b['estado'] ?? '', ['borrador', 'abierta', 'cerrada'], true) ? $b['estado'] : 'borrador';
    $po = retosTx(function (&$d) use ($b, $cats, $estado, $u) {
      $id = (string)($b['id'] ?? '');
      if ($id === '' || !isset($d['porras'][$id])) { $id = slugId($b['titulo'] ?? 'porra'); $d['porras'][$id] = ['id' => $id, 'creado' => date('c'), 'por' => $u, 'votos' => []]; }
      $p = &$d['porras'][$id];
      $p['titulo'] = txt($b['titulo'] ?? '', 80) ?: 'Porra Switcherino';
      $p['intro'] = txt($b['intro'] ?? '', 1000);
      $p['fecha'] = txt($b['fecha'] ?? '', 30); $p['cierre'] = txt($b['cierre'] ?? '', 30);
      $p['estado'] = $estado; $p['categorias'] = $cats;
      // votos a nominados que ya no existen se quitan
      $ok = []; foreach ($cats as $c) foreach ($c['nominados'] as $n) $ok[$c['id']][$n['id']] = true;
      foreach ($p['votos'] as $k => $v) { foreach ($v as $cid => $nid) if (empty($ok[$cid][$nid])) unset($p['votos'][$k][$cid]); if (empty($p['votos'][$k])) unset($p['votos'][$k]); }
      return $p;
    });
    $d = retosData();
    out(['ok' => true, 'porra' => porraVista($po, $u, $d['alias'], true)]);

  case 'porra_voto': // POST {id, cat, nom, para?} — nom vacío = quitar el voto. Se puede cambiar hasta el cierre.
    $u = requireUser(); $b = body(); $adm = isAdmin($u);
    $para = trim((string)($b['para'] ?? ''));
    if ($para !== '' && !$adm) out(['error' => 'Solo el administrador puede votar por otros'], 403);
    if ($para !== '' && $para[0] === '@') $para = '@' . txt(substr($para, 1), 30);
    $key = $para !== '' ? $para : $u;
    $res = retosTx(function (&$d) use ($b, $key, $adm) {
      $id = (string)($b['id'] ?? '');
      if (!isset($d['porras'][$id])) return ['error' => 'Esa porra no existe', 'code' => 404];
      $p = &$d['porras'][$id];
      if (!$adm && (($p['estado'] ?? '') !== 'abierta' || porraCerrada($p))) return ['error' => 'La porra ya está cerrada', 'code' => 400];
      $cid = (string)($b['cat'] ?? ''); $nid = (string)($b['nom'] ?? ''); $cat = null;
      foreach ($p['categorias'] as $c) if ($c['id'] === $cid) $cat = $c;
      if (!$cat) return ['error' => 'Esa categoría no existe', 'code' => 400];
      if ($nid === '') { unset($p['votos'][$key][$cid]); if (empty($p['votos'][$key])) unset($p['votos'][$key]); return ['ok' => true, 'mios' => (object)($p['votos'][$key] ?? [])]; }
      $ok = false; foreach ($cat['nominados'] as $n) if ($n['id'] === $nid) $ok = true;
      if (!$ok) return ['error' => 'Ese nominado no está en la categoría', 'code' => 400];
      $p['votos'][$key][$cid] = $nid;
      return ['ok' => true, 'mios' => $p['votos'][$key], 'completa' => count($p['votos'][$key]) >= count($p['categorias'])];
    });
    if (!empty($res['error'])) out(['error' => $res['error']], $res['code']);
    if ($key === $u && !empty($res['completa'])) { leerAvisoClave($u, 'po:' . (string)($b['id'] ?? '')); leerAvisoClave($u, 'po:' . (string)($b['id'] ?? '') . ':ultimo'); }
    out($res);

  case 'porra_ganador': // POST (admin) {id, cat, nom} — nom vacío = sin ganador todavía
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    $po = retosTx(function (&$d) use ($b) {
      $id = (string)($b['id'] ?? ''); if (!isset($d['porras'][$id])) return null;
      foreach ($d['porras'][$id]['categorias'] as $k => $c) if ($c['id'] === (string)($b['cat'] ?? '')) {
        $nid = (string)($b['nom'] ?? ''); $ok = $nid === '';
        foreach ($c['nominados'] as $n) if ($n['id'] === $nid) $ok = true;
        if ($ok) $d['porras'][$id]['categorias'][$k]['ganador'] = $nid ?: null;
      }
      return $d['porras'][$id];
    });
    if (!$po) out(['error' => 'Esa porra no existe'], 404);
    out(['ok' => true, 'porra' => porraVista($po, $u, retosData()['alias'], true)]);

  case 'reto_borrar': // POST (admin) {tipo: playlist|porra, id}
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body(); $k = ($b['tipo'] ?? '') === 'porra' ? 'porras' : 'playlists';
    if (is_file(retosFile())) @copy(retosFile(), retosFile() . '.bak');
    retosTx(function (&$d) use ($b, $k) { unset($d[$k][(string)($b['id'] ?? '')]); });
    out(['ok' => true]);

  // ── IGDB: buscador de juegos ──
  case 'juegos_buscar': // GET ?q=…&plat=switch-2&n=8 → { fuente, juegos }. 412 = sin configurar (la app busca entonces en RAWG)
    requireUser();
    $c = igdbCfg(); if (empty($c['id'])) out(['error' => 'IGDB no está configurado'], 412);
    $r = igdbBuscar((string)($_GET['q'] ?? ''), (string)($_GET['plat'] ?? ''), max(1, min(20, (int)($_GET['n'] ?? 8))));
    if (is_string($r)) out(['error' => $r], 502);
    out(['fuente' => 'IGDB', 'juegos' => $r]);

  case 'igdb_estado': // GET (admin) → si hay claves puestas (sin enseñarlas)
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $c = igdbCfg(); out(['configurado' => !empty($c['id']), 'fecha' => $c['fecha'] ?? null]);

  case 'igdb_guardar': // POST (admin) {id, secreto} — se prueban antes de guardarlas · {borrar:true} = quitar
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body();
    if (!empty($b['borrar'])) { jsonTx("$DIR/igdb.json", function (&$d) { $d = []; }); out(['ok' => true, 'configurado' => false]); }
    $id = trim((string)($b['id'] ?? '')); $sec = trim((string)($b['secreto'] ?? ''));
    if (!preg_match('/^[a-z0-9]{10,64}$/i', $id) || !preg_match('/^[a-z0-9]{10,64}$/i', $sec)) out(['error' => 'El Client ID y el Client Secret son dos códigos de letras y números (unos 30 caracteres cada uno)'], 400);
    if ($id === $sec) out(['error' => 'Has puesto lo mismo en las dos casillas'], 400);
    $t = igdbToken($id, $sec); if (is_string($t)) out(['error' => $t], 400);
    jsonTx("$DIR/igdb.json", function (&$d) use ($id, $sec, $t, $u) { $d = ['id' => $id, 'secreto' => $sec, 'token' => $t[0], 'caduca' => $t[1], 'fecha' => date('c'), 'por' => $u]; });
    $r = igdbBuscar('Mario Tennis Fever', 'switch-2', 3);
    if (is_string($r)) out(['ok' => true, 'configurado' => true, 'aviso' => "Claves guardadas, pero la búsqueda de prueba ha fallado: $r"]);
    out(['ok' => true, 'configurado' => true, 'prueba' => $r ? $r[0]['nombre'] : null]);

  case 'tg_estado': // GET (admin) → si el programa del PC está mandando, lo último que ha hecho y quién es quién
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $c = tgCfg(); $res = ['programa' => $c['programa'] ?? null, 'hayClave' => !empty($c['clave'])];
    $d = retosData(); $gente = [];
    foreach (($c['gente'] ?? []) as $id => $g) $gente[] = ['tgId' => (string)$id, 'username' => $g['username'] ?? '', 'nombre' => $g['nombre'] ?? '',
      'fijo' => $g['usuario'] ?? null, 'quien' => quienRetos(tgClave($id, $g['username'] ?? '', $g['nombre'] ?? '', $d['alias']), $d['alias'])];
    $res['gente'] = $gente;
    $res['log'] = array_reverse(array_slice(readJson("$DIR/telegram-log.json", []), -60));
    out($res);

  case 'tg_persona': // POST (admin) {tgId, user} — esta persona de Telegram es tal cuenta (user vacío = automático por su @)
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body(); $id = (string)($b['tgId'] ?? ''); $to = (string)($b['user'] ?? '');
    if ($to !== '' && !isset(users()[$to]) && !isPendingId($to)) out(['error' => 'Esa persona no existe'], 400);
    $antes = null;
    jsonTx(tgFile(), function (&$c) use ($id, $to, &$antes) {
      if (!isset($c['gente'][$id])) return;
      $g = $c['gente'][$id]; $antes = '@' . txt(($g['username'] ?? '') !== '' ? $g['username'] : (($g['nombre'] ?? '') !== '' ? $g['nombre'] : "tg$id"), 30);
      if ($to === '') unset($c['gente'][$id]['usuario']); else $c['gente'][$id]['usuario'] = $to;
    });
    if ($antes && $to !== '') retosMoverClave($antes, $to);
    out(['ok' => true]);

  case 'tg_importar': // POST (admin) {mensajes:[{id, tgId, username?, nombre, unix, editado?, text}]} — lo exportado del chat con Telegram Desktop
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body(); $ms = (array)($b['mensajes'] ?? []);
    if (count($ms) > 20000) out(['error' => 'Demasiados mensajes'], 400);
    @set_time_limit(600);
    if (is_file(retosFile())) @copy(retosFile(), retosFile() . '.antes-telegram');
    out(tgMeterMensajes($ms, 'importado'));

  case 'tg_ingesta': // POST {mensajes:[…], chat?, version?} con la cabecera X-GV-Ingesta: lo manda el programa del PC
    $c = tgCfg();
    if (empty($c['clave']) || !hash_equals($c['clave'], (string)($_SERVER['HTTP_X_GV_INGESTA'] ?? ''))) out(['error' => 'Clave no válida'], 403);
    $b = body(); $ms = (array)($b['mensajes'] ?? []);
    if (count($ms) > 2000) out(['error' => 'Demasiados mensajes'], 400);
    @set_time_limit(300);
    jsonTx(tgFile(), function (&$cc) use ($b) { $cc['programa'] = ['visto' => date('c'), 'version' => txt($b['version'] ?? '', 20), 'chat' => txt($b['chat'] ?? '', 80)]; });
    out(tgMeterMensajes($ms, 'telegram'));

  case 'reto_alias': // POST (admin) {alias, user} — «mario64» es tal usuario (user vacío = nadie)
    $u = requireUser(); if (!isAdmin($u)) out(['error' => 'Solo para administradores'], 403);
    $b = body(); $a = normAlias($b['alias'] ?? ''); $to = (string)($b['user'] ?? '');
    if ($a === '') out(['error' => 'Falta el apodo'], 400);
    if ($to !== '' && !isset(users()[$to]) && !isPendingId($to)) out(['error' => 'Esa persona no existe'], 400);
    retosTx(function (&$d) use ($a, $to) { if ($to === '') unset($d['alias'][$a]); else $d['alias'][$a] = $to; });
    if ($to !== '') retosMoverClave('@' . $a, $to);
    out(['ok' => true]);

  default:
    out(['error' => 'Acción desconocida'], 404);
}
