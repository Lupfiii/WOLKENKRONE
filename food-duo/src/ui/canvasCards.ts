// Teilbare Bilder (9:16 Story-Format) per Canvas – zuverlässig auch in iOS Safari, ohne Fremdbibliothek.
export interface CardSpec {
  width?: number;
  height?: number;
  theme: 'terracotta' | 'olive' | 'orange' | 'espresso' | 'cream';
  photo?: Blob | null;
  kicker?: string;
  title: string;
  big?: string;
  bigLabel?: string;
  sub?: string;
  lines?: string[];
  chips?: string[];
  people?: { name: string; value: string; color: string }[];
}

const THEMES: Record<CardSpec['theme'], { bg: [string, string]; fg: string; muted: string; accent: string }> = {
  terracotta: { bg: ['#d2694a', '#a9472b'], fg: '#fff8f0', muted: 'rgba(255,248,240,0.75)', accent: '#ffd9a8' },
  olive: { bg: ['#8d9b57', '#5c6a35'], fg: '#fbf7ec', muted: 'rgba(251,247,236,0.75)', accent: '#f3e3a8' },
  orange: { bg: ['#f2a54f', '#d0702a'], fg: '#fffaf2', muted: 'rgba(255,250,242,0.8)', accent: '#7a2f14' },
  espresso: { bg: ['#3a2a21', '#17100c'], fg: '#f8eee3', muted: 'rgba(248,238,227,0.7)', accent: '#f0a35a' },
  cream: { bg: ['#fbf3e6', '#efdcc4'], fg: '#2b211b', muted: 'rgba(43,33,27,0.65)', accent: '#c65d3b' },
};

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) return createImageBitmap(blob);
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode();
  return img;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1]!;
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const DISPLAY = "'Fraunces Variable', Georgia, serif";
const BODY = "'Manrope Variable', -apple-system, system-ui, sans-serif";

export async function renderCard(spec: CardSpec): Promise<Blob> {
  const W = spec.width ?? 1080;
  const H = spec.height ?? 1920;
  const t = THEMES[spec.theme];
  try {
    await Promise.all([document.fonts.load(`700 80px ${DISPLAY}`), document.fonts.load(`700 40px ${BODY}`)]);
  } catch {
    /* Systemschrift als Fallback */
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, t.bg[0]);
  g.addColorStop(1, t.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Dekorative Kreise (Logo-Motiv)
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = t.fg;
  ctx.beginPath();
  ctx.arc(W * 0.92, H * 0.06, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W * 0.05, H * 0.97, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const pad = 84;
  let y = 150;
  // Branding
  ctx.fillStyle = t.fg;
  ctx.font = `800 34px ${BODY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('FOOD', pad, y);
  const fw = ctx.measureText('FOOD ').width;
  ctx.fillStyle = t.accent;
  ctx.fillText('DUO', pad + fw, y);
  if (spec.kicker) {
    ctx.fillStyle = t.muted;
    ctx.font = `700 28px ${BODY}`;
    const kw = ctx.measureText(spec.kicker.toUpperCase()).width;
    ctx.fillText(spec.kicker.toUpperCase(), W - pad - kw, y);
  }
  y += 60;

  if (spec.photo) {
    try {
      const img = await loadBitmap(spec.photo);
      const pw = W - pad * 2;
      const ph = Math.round(pw * 1.02);
      const iw = 'naturalWidth' in img ? img.naturalWidth : img.width;
      const ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
      const scale = Math.max(pw / iw, ph / ih);
      const sw = pw / scale;
      const sh = ph / scale;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 20;
      roundRect(ctx, pad, y, pw, ph, 56);
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, pad, y, pw, ph, 56);
      ctx.clip();
      ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, pad, y, pw, ph);
      ctx.restore();
      y += ph + 80;
    } catch {
      y += 40;
    }
  } else y += 160;

  // Titel
  ctx.fillStyle = t.fg;
  ctx.font = `700 86px ${DISPLAY}`;
  for (const line of wrapText(ctx, spec.title, W - pad * 2, 3)) {
    ctx.fillText(line, pad, y);
    y += 98;
  }
  y += 10;
  if (spec.big) {
    ctx.font = `800 ${spec.photo ? 170 : 260}px ${DISPLAY}`;
    ctx.fillStyle = t.accent;
    ctx.fillText(spec.big, pad - 6, y + (spec.photo ? 130 : 210));
    y += spec.photo ? 160 : 250;
    if (spec.bigLabel) {
      ctx.font = `700 40px ${BODY}`;
      ctx.fillStyle = t.fg;
      ctx.fillText(spec.bigLabel, pad, y + 20);
      y += 70;
    }
  }
  if (spec.sub) {
    ctx.font = `600 38px ${BODY}`;
    ctx.fillStyle = t.muted;
    for (const line of wrapText(ctx, spec.sub, W - pad * 2, 3)) {
      ctx.fillText(line, pad, y + 30);
      y += 52;
    }
    y += 20;
  }
  if (spec.people?.length) {
    y += 20;
    const colW = (W - pad * 2 - 30) / spec.people.length;
    spec.people.forEach((p, i) => {
      const x = pad + i * (colW + 30);
      roundRect(ctx, x, y, colW, 150, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x + 58, y + 75, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.fg;
      ctx.font = `700 32px ${BODY}`;
      ctx.fillText(wrapText(ctx, p.name, colW - 200, 1)[0] ?? '', x + 100, y + 86);
      ctx.font = `800 58px ${DISPLAY}`;
      const vw = ctx.measureText(p.value).width;
      ctx.fillText(p.value, x + colW - vw - 30, y + 96);
    });
    y += 190;
  }
  if (spec.lines?.length) {
    ctx.font = `700 40px ${BODY}`;
    ctx.fillStyle = t.fg;
    for (const l of spec.lines.slice(0, 5)) {
      ctx.fillText(l, pad, y + 30);
      y += 64;
    }
  }
  if (spec.chips?.length) {
    let x = pad;
    const cy = H - 220;
    ctx.font = `700 32px ${BODY}`;
    for (const c of spec.chips) {
      const w = ctx.measureText(c).width + 56;
      if (x + w > W - pad) break;
      roundRect(ctx, x, cy, w, 74, 37);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.fillStyle = t.fg;
      ctx.fillText(c, x + 28, cy + 49);
      x += w + 16;
    }
  }
  ctx.font = `600 28px ${BODY}`;
  ctx.fillStyle = t.muted;
  ctx.fillText('Gemeinsam getestet mit FOOD DUO', pad, H - 90);

  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Export fehlgeschlagen'))), 'image/png'));
}

/** Teilt über das iOS-Teilen-Menü (in Fotos sichern, Instagram …) oder lädt herunter. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
