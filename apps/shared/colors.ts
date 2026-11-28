// Farbprüfung für Teams: Lesbarkeit auf dem dunklen Show-Hintergrund und Unterscheidbarkeit der Teams untereinander.
const BACKGROUND = '#120f16';

function rgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map(char => char + char).join('') : value;
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255) as [number, number, number];
}
const linear = (channel: number) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/** Relative Leuchtdichte nach WCAG. */
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrastverhältnis nach WCAG (1 … 21). */
export function contrast(a: string, b: string = BACKGROUND) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function lab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(linear);
  const f = (t: number) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Wahrgenommener Farbabstand (CIE76). Unter etwa 25 sind Teamfarben auf Distanz schwer zu unterscheiden. */
export function distance(a: string, b: string) {
  const [l1, a1, b1] = lab(a), [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export interface ColorIssue { teams: string[]; message: string }

/** Hinweise für den Editor; Teams bleiben zusätzlich über Name und Wappen unterscheidbar (nie nur Farbe). */
export function colorIssues(teams: { name: string; color: string }[]): ColorIssue[] {
  const issues: ColorIssue[] = [];
  for (const team of teams) {
    if (contrast(team.color) < 3) issues.push({ teams: [team.name], message: `${team.name}: Farbe ist auf dem dunklen TV-Hintergrund kaum sichtbar (Kontrast ${contrast(team.color).toFixed(1)} : 1, empfohlen ≥ 3).` });
  }
  for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) {
    const gap = distance(teams[i].color, teams[j].color);
    if (gap < 25) issues.push({ teams: [teams[i].name, teams[j].name], message: `${teams[i].name} und ${teams[j].name}: Farben sind schwer zu unterscheiden (Abstand ${Math.round(gap)}, empfohlen ≥ 25).` });
  }
  return issues;
}
