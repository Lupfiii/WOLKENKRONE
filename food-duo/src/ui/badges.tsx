// Eigene Achievement-Medaillen (SVG, selbst gestaltet – keine Fremd-Assets).
import type { JSX } from "react";
const GLYPHS: Record<string, JSX.Element> = {
  bite: (
    <g>
      <path d="M50 30a20 20 0 1 0 19.4 24.8 7 7 0 0 1-6.6-9.3 7 7 0 0 1-6.5-9.6A20 20 0 0 0 50 30z" fill="#fff6ea" />
      <circle cx="44" cy="48" r="2.6" fill="#c65d3b" /><circle cx="52" cy="56" r="2.6" fill="#75844a" /><circle cx="42" cy="58" r="2.2" fill="#e8913a" />
    </g>
  ),
  compass: (
    <g>
      <circle cx="50" cy="50" r="19" fill="none" stroke="#fff6ea" strokeWidth="4" />
      <path d="M50 36l5.5 14L50 64l-5.5-14z" fill="#fff6ea" /><path d="M50 36l5.5 14h-11z" fill="#ffd6a8" />
    </g>
  ),
  crown: <path d="M32 60l-2-22 11 9 9-14 9 14 11-9-2 22z M33 64h34v5H33z" fill="#fff6ea" />,
  hearts: (
    <g fill="#fff6ea">
      <path d="M42 46c2.4-5 10-3.8 10 1.8 0 5-7 8.8-10 11.6-3-2.8-10-6.6-10-11.6 0-5.6 7.6-6.8 10-1.8z" opacity="0.75" />
      <path d="M58 46c2.4-5 10-3.8 10 1.8 0 5-7 8.8-10 11.6-3-2.8-10-6.6-10-11.6 0-5.6 7.6-6.8 10-1.8z" />
    </g>
  ),
  coin: (
    <g>
      <circle cx="50" cy="50" r="18" fill="#fff6ea" />
      <path d="M56 42.5a9 9 0 1 0 0 15M41 48h11M41 53h11" fill="none" stroke="#b9842a" strokeWidth="3.4" strokeLinecap="round" />
    </g>
  ),
  star: <path d="M50 30l5.9 12.2 13.4 1.9-9.7 9.4 2.3 13.3L50 60.5l-11.9 6.3 2.3-13.3-9.7-9.4 13.4-1.9z" fill="#fff6ea" />,
  globe: (
    <g fill="none" stroke="#fff6ea" strokeWidth="3.4">
      <circle cx="50" cy="50" r="18" /><ellipse cx="50" cy="50" rx="8" ry="18" /><path d="M33 44h34M33 56h34" />
    </g>
  ),
  cake: (
    <g fill="#fff6ea">
      <rect x="34" y="48" width="32" height="18" rx="4" />
      <path d="M34 54c4 3 8 3 10.6 0 2.6 3 8.2 3 10.8 0 2.6 3 6.6 3 10.6 0v-2H34z" fill="#ffd6a8" />
      <rect x="48" y="38" width="4" height="10" rx="2" /><path d="M50 29c3 4 3 6 0 8-3-2-3-4 0-8z" fill="#ffc46b" />
    </g>
  ),
  dice: (
    <g>
      <rect x="33" y="33" width="34" height="34" rx="8" fill="#fff6ea" transform="rotate(-8 50 50)" />
      <g fill="#c65d3b"><circle cx="42" cy="43" r="3" /><circle cx="50" cy="50" r="3" /><circle cx="58" cy="57" r="3" /></g>
    </g>
  ),
  bolt: <path d="M54 28L36 54h12l-4 18 20-28H52z" fill="#fff6ea" />,
  bucket: (
    <g>
      <path d="M34 42h32l-4 26H38z" fill="#fff6ea" /><path d="M36 42c0-9 28-9 28 0" fill="none" stroke="#fff6ea" strokeWidth="3" />
      <circle cx="44" cy="36" r="4" fill="#ffd6a8" /><circle cx="54" cy="34" r="5" fill="#ffc46b" />
    </g>
  ),
  phone: (
    <g>
      <rect x="38" y="30" width="24" height="40" rx="6" fill="#fff6ea" />
      <path d="M46 44l9 6-9 6z" fill="#c65d3b" />
    </g>
  ),
};

const PALETTES: [string, string][] = [
  ['#e07a57', '#b9502f'], ['#a3b06a', '#6d7c42'], ['#f2a54f', '#d0762a'], ['#e3b955', '#b98a26'],
];

export function BadgeIcon({ icon, size = 64, index = 0 }: { icon: string; size?: number; index?: number }) {
  const [a, b] = PALETTES[Math.abs(index) % PALETTES.length]!;
  const id = `bg-${icon}-${index}`;
  // Gezackte Medaillenkante
  const teeth = 16;
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const ang = (Math.PI * i) / teeth;
    const r = i % 2 === 0 ? 46 : 42;
    pts.push(`${(50 + r * Math.cos(ang)).toFixed(2)},${(50 + r * Math.sin(ang)).toFixed(2)}`);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <polygon points={pts.join(' ')} fill={`url(#${id})`} />
      <circle cx="50" cy="50" r="34" fill="none" stroke="rgba(255,246,234,0.45)" strokeWidth="1.6" strokeDasharray="2 3" />
      {GLYPHS[icon] ?? GLYPHS.star}
    </svg>
  );
}
