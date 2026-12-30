import React, { useEffect, useState } from 'react';
import { Check, Loader } from 'lucide-react';
import { useAccount, igdbEstado, igdbGuardar } from '../../community/account';
import { reintentarIgdb } from '../../utils/buscador';

/* Ajustes (solo administradores): claves de IGDB. Se prueban y se guardan en el servidor; nunca vuelven a la app. */
export default function IgdbAdmin() {
  const { me } = useAccount();
  const [st, setSt] = useState(null);
  const [id, setId] = useState('');
  const [secreto, setSecreto] = useState('');
  const [editar, setEditar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (me?.admin) igdbEstado().then(setSt).catch(() => setSt(null)); }, [me?.admin]);
  if (!me?.admin || !st) return null;
  const manda = async body => {
    setBusy(true); setMsg(null);
    try {
      const r = await igdbGuardar(body);
      setSt({ configurado: r.configurado }); setId(''); setSecreto(''); setEditar(false); reintentarIgdb();
      setMsg(r.aviso ? { mal: true, t: r.aviso } : { t: !r.configurado ? 'Claves quitadas: se vuelve a buscar en RAWG.' : r.prueba ? `Funciona. Búsqueda de prueba: ha encontrado «${r.prueba}».` : 'Claves guardadas y aceptadas por IGDB.' });
    } catch (e) { setMsg({ mal: true, t: e.message }); }
    setBusy(false);
  };
  return (
    <section className="igdb-admin">
      <h3>Buscador de juegos: IGDB</h3>
      {st.configurado && !editar ? (
        <div className="igdb-fila">
          <span className="igdb-ok"><Check size={14}/> Activado para todos</span>
          <button className="gv-link" onClick={() => { setEditar(true); setMsg(null); }}>Cambiar claves</button>
          <button className="gv-link" disabled={busy} onClick={() => manda({ borrar: true })}>Quitar</button>
        </div>
      ) : (
        <form onSubmit={e => { e.preventDefault(); manda({ id, secreto }); }}>
          <p>IGDB pide dos códigos, que salen en <a href="https://dev.twitch.tv/console/apps" target="_blank" rel="noreferrer">dev.twitch.tv/console/apps</a>, dentro de tu aplicación («Administrar»): el <b>ID de cliente</b> y el <b>secreto del cliente</b> (botón «Nuevo secreto»). Se guardan solo en tu servidor.</p>
          <label className="field-label" htmlFor="igdb-id">ID de cliente (Client ID)</label>
          <input id="igdb-id" className="field-input" autoComplete="off" spellCheck="false" value={id} onChange={e => setId(e.target.value)}/>
          <label className="field-label" htmlFor="igdb-sec">Secreto del cliente (Client Secret)</label>
          <input id="igdb-sec" className="field-input" type="password" autoComplete="new-password" value={secreto} onChange={e => setSecreto(e.target.value)}/>
          <div className="igdb-fila">
            <button className="btn btn-primary btn-md" disabled={busy || !id.trim() || !secreto.trim()}>{busy && <Loader size={14} className="spin"/>} Probar y guardar</button>
            {editar && <button type="button" className="gv-link" onClick={() => setEditar(false)}>Cancelar</button>}
          </div>
        </form>
      )}
      {msg && <p role="status" className={msg.mal ? 'igdb-mal' : 'igdb-ok'}>{msg.t}</p>}
    </section>
  );
}
