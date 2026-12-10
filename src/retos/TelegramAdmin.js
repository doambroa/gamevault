import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader, Check, Upload, RefreshCw, AlertTriangle } from 'lucide-react';
import { Modal, Btn } from '../components/ui/index';
import { tgEstado, tgPersona, tgImportar } from '../community/account';

// Lo exportado con Telegram Desktop (result.json) → solo los mensajes con enlaces de YouTube
export function mensajesDeExport(json) {
  const plano = t => Array.isArray(t) ? t.map(p => typeof p === 'string' ? p : p.type === 'text_link' ? `${p.text} ${p.href || ''}` : (p.text || '')).join('') : String(t || '');
  const out = [];
  for (const m of json?.messages || []) {
    if (m.type !== 'message' || !String(m.from_id || '').startsWith('user')) continue;
    const text = plano(m.text);
    if (!/youtu\.?be/i.test(text)) continue;
    out.push({ id: m.id, tgId: String(m.from_id).slice(4), nombre: m.from || '', unix: Number(m.date_unixtime) || Math.floor(new Date(m.date).getTime() / 1000),
      editado: Number(m.edited_unixtime) || 0, text });
  }
  return out;
}

const HECHO = { puesto: 'Puesto', cambiado: 'Cambiado', ya: 'Ya estaba', no: 'No entra', fuera: 'Fuera de fecha' };
const fmt = iso => iso ? new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

export function TelegramModal({ gente, onClose, recargar }) {
  const [st, setSt] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [imp, setImp] = useState(null);
  const fileRef = useRef(null);

  const cargar = useCallback(async () => {
    try { setSt(await tgEstado()); setErr(''); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const persona = async (tgId, user) => {
    setBusy('p' + tgId); try { await tgPersona(tgId, user); await cargar(); await recargar(); } catch (e) { alert(e.message); } finally { setBusy(''); }
  };
  const importar = async f => {
    if (!f) return;
    setBusy('importar'); setImp(null); setErr('');
    try {
      const json = JSON.parse(await f.text());
      const ms = mensajesDeExport(json);
      if (!ms.length) throw new Error('En ese fichero no hay mensajes con enlaces de YouTube (¿es el result.json del chat, exportado en formato JSON?)');
      const r = await tgImportar(ms);
      setImp({ ...r, nombre: json.name || f.name, mensajes: ms.length });
      await cargar(); await recargar();
    } catch (e) { setErr(e instanceof SyntaxError ? 'Ese fichero no es un JSON válido. En Telegram Desktop elige «Formato: JSON» al exportar.' : e.message); }
    finally { setBusy(''); if (fileRef.current) fileRef.current.value = ''; }
  };

  const pr = st?.programa;
  const hace = pr?.visto ? (Date.now() - new Date(pr.visto).getTime()) / 60000 : null;
  const vivo = hace !== null && hace < 10;
  return (
    <Modal open onClose={onClose} title="Telegram: temas desde el grupo" width={680}>
      {!st && !err && <p className="gv-muted"><Loader size={14} className="spin"/> Mirando cómo está…</p>}
      {err && <p className="field-error tg-err">{err}</p>}
      {st && (
        <div className="tg">
          <div className={'tg-estado' + (vivo ? ' bien' : ' mal')}>
            <div className="tg-estado-t">
              {vivo ? <Check size={16}/> : <AlertTriangle size={16}/>}
              <span>{vivo ? <>El programa <b>Switcherino Telegram</b> de tu PC está leyendo <b>«{pr.chat || 'Switcherino 2'}»</b> (última vez {fmt(pr.visto)}).</>
                : pr ? <>El programa de tu PC no manda nada desde el {fmt(pr.visto)}. ¿Está el PC encendido y el programa abierto?</>
                : <>Todavía no ha llegado nada del programa <b>Switcherino Telegram</b> de tu PC.</>}</span>
            </div>
            <div className="rt-acc"><span style={{ flex: 1 }}/><Btn variant="ghost" size="sm" onClick={cargar}><RefreshCw size={14}/> Comprobar</Btn></div>
          </div>

          <section className="tg-bloque">
            <h4>Cómo lo entiende</h4>
            <p className="rt-hint">Cada enlace de YouTube que alguien pone en el grupo va a la playlist en marcha con su nombre: al día que diga el mensaje («Día 2» o «#2») o, si no dice ninguno, al de hoy. Sin día escrito nunca toca los días anteriores: si un mensaje es de otro día (por ejemplo, el PC estuvo apagado), solo rellena ese día si estaba vacío. Si alguien manda otro tema el mismo día, vale el último. Los tráileres, gameplays y Directs no cuentan.</p>
          </section>

          <section className="tg-bloque">
            <h4>Meter un historial exportado</h4>
            <p className="rt-hint">Por si el programa no estuvo funcionando unos días: en Telegram Desktop abre el grupo → ⋮ → <b>Exportar historial del chat</b> → quita fotos y vídeos, <b>Formato: JSON</b>, desde el día que empezó la playlist. Luego sube aquí el <b>result.json</b>. No se duplica nada: lo que ya está se deja.</p>
            <div className="rt-acc">
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => importar(e.target.files?.[0])}/>
              <Btn variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={busy === 'importar'}>{busy === 'importar' ? <Loader size={14} className="spin"/> : <Upload size={14}/>} Subir result.json</Btn>
            </div>
            {imp && <p className="tg-imp"><Check size={14}/> «{imp.nombre}»: {imp.mensajes} mensajes con enlace → {imp.cuenta.puesto} puestos, {imp.cuenta.cambiado} cambiados, {imp.cuenta.ya} ya estaban, {imp.cuenta.no} no entran{imp.cuenta.fuera ? `, ${imp.cuenta.fuera} de antes o después de la playlist` : ''}.</p>}
          </section>

          {st.gente?.length > 0 && (
            <section className="tg-bloque">
              <h4>Quién es quién en Telegram</h4>
              <p className="rt-hint">Se unen solos si su @ de Telegram es su usuario (o un apodo que ya uniste). Si no, elige su cuenta y sus temas pasan a ella.</p>
              <div className="rt-alias">
                {st.gente.map(g => (
                  <div key={g.tgId} className="rt-alias-row">
                    <b>{g.username ? '@' + g.username : g.nombre}{g.username && g.nombre ? <small> {g.nombre}</small> : null}</b>
                    <select className="field-input field-select" value={g.fijo || (g.quien?.sinCuenta ? '' : g.quien?.user || '')} disabled={busy === 'p' + g.tgId} onChange={e => persona(g.tgId, e.target.value)} aria-label={'Cuenta de ' + (g.username || g.nombre)}>
                      <option value="">{g.quien?.sinCuenta ? 'Sin cuenta (sale como ' + g.quien.display + ')' : 'Automático'}</option>
                      {(gente || []).map(p => <option key={p.user} value={p.user}>{p.display}{p.pending ? ' (sin reclamar)' : ''}</option>)}
                    </select>
                    {busy === 'p' + g.tgId && <Loader size={14} className="spin"/>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {st.log?.length > 0 && (
            <section className="tg-bloque">
              <h4>Últimos enlaces</h4>
              <div className="tg-log">
                {st.log.map((l, k) => (
                  <div key={k} className={'tg-log-row h-' + l.hecho}>
                    <span className="tg-log-h">{HECHO[l.hecho] || l.hecho}</span>
                    <span className="tg-log-t"><b>{l.de}</b>{l.dia ? ` · día ${l.dia}` : ''} · <a href={'https://www.youtube.com/watch?v=' + l.yt} target="_blank" rel="noreferrer">{l.titulo || l.yt}</a>{l.motivo ? <i> — {l.motivo}</i> : null}</span>
                    <small>{fmt(l.fecha)}</small>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      <div className="rt-acc"><span style={{ flex: 1 }}/><Btn onClick={onClose}>Hecho</Btn></div>
    </Modal>
  );
}
