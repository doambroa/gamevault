import React, { useEffect, useMemo, useRef } from 'react';
import { useAccount, soploUrl } from '../../community/account';
import { getTheme } from '../../utils/theme';
import './Jugar.css';

// «Jugar»: Soplo (el catálogo de ROMs de Daniel) dentro de GameVault, jugable en el navegador.
// Es la web de Soplo (/soplo/web/) en un marco, con la misma cuenta: en la web va la cookie de sesión
// y en las apps se le pasa el token de GameVault. También se le pasa el tema (claro u oscuro) y sus cambios.
export default function JugarPage() {
  const acc = useAccount();
  const frame = useRef(null);
  const base = acc.me ? soploUrl() : null;
  // el tema solo al cargar: los cambios van por mensaje (así no se recarga el marco)
  const url = useMemo(() => base && base + (base.includes('#') ? '&' : '#') + 'tema=' + getTheme(), [base]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const send = () => { try { frame.current && frame.current.contentWindow.postMessage({ type: 'gv-theme', theme: getTheme() }, '*'); } catch (e) { /* nada */ } };
    window.addEventListener('gv-theme', send);
    return () => window.removeEventListener('gv-theme', send);
  }, []);
  if (!url) return (
    <div className="page"><div className="jugar-vacio">
      <h1 className="page-title">Jugar</h1>
      <p>Entra con tu cuenta para jugar a la colección desde aquí.</p>
    </div></div>
  );
  return (
    <div className="jugar">
      <iframe ref={frame} className="jugar-frame" src={url} title="Soplo" allow="fullscreen; gamepad; autoplay" allowFullScreen />
    </div>
  );
}
