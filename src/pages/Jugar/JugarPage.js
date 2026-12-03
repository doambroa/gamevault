import React from 'react';
import { useAccount, soploUrl } from '../../community/account';
import './Jugar.css';

// «Jugar»: Soplo (el catálogo de ROMs de Daniel) dentro de GameVault, jugable en el navegador.
// Es la web de Soplo (/soplo/web/) en un marco, con la misma cuenta: en la web va la cookie de sesión
// y en las apps se le pasa el token de GameVault.
export default function JugarPage() {
  const acc = useAccount();
  const url = acc.me ? soploUrl() : null;
  if (!url) return (
    <div className="page"><div className="jugar-vacio">
      <h1 className="page-title">Jugar</h1>
      <p>Entra con tu cuenta para jugar a la colección desde aquí.</p>
    </div></div>
  );
  return (
    <div className="jugar">
      <iframe className="jugar-frame" src={url} title="Soplo" allow="fullscreen; gamepad; autoplay" allowFullScreen />
    </div>
  );
}
