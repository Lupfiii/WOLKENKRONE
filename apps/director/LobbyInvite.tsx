import { QRCodeSVG } from 'qrcode.react';
import type { View } from '../../packages/contracts/index.js';

export function LobbyInvite({ view }: { view: View }) {
  const url = new URL('/companion', location.origin);
  const loopback = ['localhost', '[::1]', '0.0.0.0'].includes(url.hostname) || url.hostname.startsWith('127.');
  const address = loopback ? view.lanAddresses?.[0] : url.hostname;
  if (address) url.hostname = address;
  url.hash = new URLSearchParams({ session: view.session.id, code: view.joinCode ?? '' }).toString();
  return <section aria-label="Smartphone-Beitritt">
    <p>Session-Code <strong className="join-code">{view.joinCode}</strong><br/>{Object.values(view.session.ready).filter(Boolean).length} bereit</p>
    {address ? <>
      <QRCodeSVG value={url.href} size={192} marginSize={4} title="QR-Code zum Beitritt in diese Lobby" />
      <p><a href={url.href} style={{ overflowWrap: 'anywhere', textDecoration: 'underline' }}>{url.href}</a></p>
    </> : <p>Für den Smartphone-Link die Regie über die WLAN-IP öffnen.</p>}
  </section>;
}
