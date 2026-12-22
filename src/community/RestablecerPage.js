import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { KeyRound, Check, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { Btn, Input } from '../components/ui/index';
import { resetInfo, resetCambiar, login, useAccount, IS_APP } from './account';
import { Avatar } from './ui';

// Poner una contraseña nueva con el enlace que manda el administrador (vale una vez y 24 horas)
export default function RestablecerPage() {
  const { t } = useParams();
  const acc = useAccount();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [ver, setVer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hecho, setHecho] = useState(false);
  useEffect(() => { resetInfo(t).then(setInfo).catch(e => setErr(e.message)); }, [t]);

  const enviar = async e => {
    e.preventDefault();
    if (p1.length < 6) { setErr('La contraseña debe tener al menos 6 caracteres'); return; }
    if (p1 !== p2) { setErr('Las dos contraseñas no coinciden'); return; }
    setBusy(true); setErr('');
    try {
      const r = await resetCambiar(t, p1);
      // y se entra ya con ella (si en este navegador había otra cuenta abierta, se queda como estaba)
      if (!IS_APP && (!acc.me || acc.me.user === r.user)) { try { await login({ user: r.user, pass: p1 }); } catch {} }
      setHecho(true);
    } catch (ex) { setErr(ex.message); }
    setBusy(false);
  };

  return (
    <div className="gv-gate">
      <div className="gv-gate-card gv-reset">
        <span className="gv-reset-ico"><KeyRound size={26}/></span>
        <h1>Contraseña nueva</h1>
        {!info && !err && <p className="gv-muted">Comprobando el enlace…</p>}
        {!info && err && <p className="gv-error gv-reset-mal"><AlertTriangle size={16}/> {err}</p>}
        {info && !hecho && (
          <form className="gv-login" onSubmit={enviar}>
            <p className="gv-reset-quien"><Avatar user={{ user: info.user, display: info.display }} size={34}/> <span>Para la cuenta <b>{info.display}</b> <small>(usuario «{info.user}»)</small></span></p>
            <Input label="Contraseña nueva" type={ver ? 'text' : 'password'} value={p1} onChange={e => setP1(e.target.value)} autoComplete="new-password" placeholder="Mínimo 6 caracteres" autoFocus/>
            <Input label="Repítela" type={ver ? 'text' : 'password'} value={p2} onChange={e => setP2(e.target.value)} autoComplete="new-password"/>
            <button type="button" className="gv-link" onClick={() => setVer(v => !v)}>{ver ? <EyeOff size={12}/> : <Eye size={12}/>} {ver ? 'Ocultar' : 'Ver lo que escribo'}</button>
            {err && <p className="gv-error">{err}</p>}
            <Btn type="submit" size="lg" disabled={busy || !p1 || !p2}>{busy ? 'Guardando…' : 'Guardar la contraseña'}</Btn>
            <p className="gv-muted" style={{ fontSize: 12, margin: 0 }}>Vale también para Créditos Finales. Tu colección no se toca. Se cerrará la sesión en las apps de tus otros aparatos: entra allí con la contraseña nueva.</p>
          </form>
        )}
        {hecho && (
          <div className="gv-olvido-ok" role="status">
            <Check size={18}/>
            <p><b>¡Contraseña cambiada!</b> Ya puedes entrar con ella aquí, en las apps y en Créditos Finales.</p>
          </div>
        )}
        {(hecho || (!info && err)) && <Btn variant="secondary" onClick={() => { window.location.hash = '#/'; window.location.reload(); }}>Ir a GameVault</Btn>}
      </div>
    </div>
  );
}
