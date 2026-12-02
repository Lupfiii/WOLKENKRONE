import { describe, expect, it } from 'vitest';
import { achievementStatus, currentChallenges, isoWeek } from '../../src/core/achievements';
import { parseBackup, planRestore, BACKUP_FORMAT } from '../../src/core/backup';
import { compareVersions, unseenReleases, CHANGELOG } from '../../src/core/changelog';
import { cleanUrl, detectPlatform, extractUrl, formatInviteCode, generateInviteCode, INVITE_ALPHABET, normalizeInviteCode, pickRandom, rouletteCandidates, titleHint } from '../../src/core/misc';
import { bucketSchema, costPerServing, entrySchema, todayIso } from '../../src/core/model';
import { bestAgreement, compareRatings, duoScore, entryResult, formatScore, personalScore, roundScore, scoreTier } from '../../src/core/scoring';
import { addQuantities, guessGroup, ingredientKey, planMerge, recipeToShopping, shoppingTotals } from '../../src/core/shopping';
import { overview, ranking, scoreEntries } from '../../src/core/stats';
import { buildWrapped, wrappedPeriods } from '../../src/core/wrapped';
import { A, B, criteria, entry, rating, uniform } from './fixtures';

describe('Bewertung', () => {
  it('berechnet den gewichteten Durchschnitt mit den Standardgewichten', () => {
    // 35/20/15/10/10/10 → (10*35 + 5*20 + 8*15 + 2*10 + 6*10 + 9*10) / 100 = 7.4
    const s = { taste: 10, value: 5, satiety: 8, effort: 2, looks: 6, repeat: 9 };
    expect(personalScore(s, criteria)).toBeCloseTo(7.4, 10);
  });

  it('ignoriert fehlende Kategorien und normiert die übrigen Gewichte', () => {
    expect(personalScore({ taste: 8, value: 4 }, criteria)).toBeCloseTo((8 * 35 + 4 * 20) / 55, 10);
    expect(personalScore({}, criteria)).toBeNull();
  });

  it('begrenzt manipulierte Werte auf 0–10', () => {
    expect(personalScore({ taste: 99, value: -5, satiety: 10, effort: 10, looks: 10, repeat: 10 }, criteria)).toBeCloseTo((10 * 35 + 0 + 10 * 45) / 100, 10);
  });

  it('Gesamtbewertung ist der Mittelwert beider ungerundeter Einzelbewertungen', () => {
    expect(duoScore(7.25, 8.4)).toBeCloseTo(7.825, 10);
    expect(formatScore(duoScore(7.25, 8.4))).toBe('7,8');
    expect(duoScore(7, null)).toBeNull();
  });

  it('rundet ohne Gleitkomma-Fehler', () => {
    expect(roundScore(7.85)).toBe(7.9);
    expect(roundScore(8.05)).toBe(8.1);
    expect(roundScore(9.95)).toBe(10);
    expect(formatScore(10)).toBe('10,0');
  });

  it('ordnet die Stufen anhand des gerundeten Werts zu', () => {
    expect(scoreTier(0).label).toBe('Food-Fail');
    expect(scoreTier(2.9).label).toBe('Food-Fail');
    expect(scoreTier(2.96).label).toBe('Kein zweites Mal'); // angezeigt als 3,0
    expect(scoreTier(4.9).label).toBe('Kein zweites Mal');
    expect(scoreTier(5).label).toBe('Ganz okay');
    expect(scoreTier(6.94).label).toBe('Ganz okay');
    expect(scoreTier(7).label).toBe('Richtig lecker');
    expect(scoreTier(8.5).label).toBe('Food-Highlight');
    expect(scoreTier(9.9).label).toBe('Absoluter Favorit');
    expect(scoreTier(9.96).label).toBe('Legendary Food');
    expect(scoreTier(10).label).toBe('Legendary Food');
  });

  it('findet die Kategorie mit der größten Übereinstimmung (Gleichstand → höhere Gewichtung)', () => {
    const rows = compareRatings({ taste: 8, value: 6, satiety: 7, effort: 3 }, { taste: 8, value: 6, satiety: 4, effort: 9 }, criteria);
    expect(bestAgreement(rows)?.criterion.id).toBe('taste');
  });

  it('Blind-Rating-Zustände aus Sicht beider Partner', () => {
    const e = entry({ ratedBy: [] });
    const members = [A, B];
    expect(entryResult(e, [], A, members, criteria).state).toBe('unrated');
    const e1 = { ...e, ratedBy: [B] };
    // A sieht nur, DASS B bewertet hat – nicht den Wert (Rating von B nicht enthüllt → wird ignoriert)
    const hidden = rating(e.id, B, uniform(9), false);
    const r = entryResult(e1, [hidden], A, members, criteria);
    expect(r.state).toBe('needMine');
    expect(r.partner).toBeNull();
    expect(r.duo).toBeNull();
    const e2 = { ...e, ratedBy: [B, A] };
    const mine = rating(e.id, A, uniform(7), false);
    expect(entryResult(e2, [mine, hidden], A, members, criteria).state).toBe('revealPending');
    const res = entryResult(e2, [{ ...mine, revealed: true }, { ...hidden, revealed: true }], A, members, criteria);
    expect(res.state).toBe('revealed');
    expect(res.duo).toBeCloseTo(8, 10);
    expect(entryResult({ ...e, ratedBy: [A] }, [mine], A, [A], criteria).state).toBe('solo');
  });
});

describe('Einkaufsliste', () => {
  it('normalisiert Zutatennamen', () => {
    expect(ingredientKey('Tomaten')).toBe(ingredientKey('Tomate'));
    expect(ingredientKey('Zwiebeln (rot)')).toBe('zwiebel');
  });

  it('führt kompatible Mengen zusammen und rechnet Einheiten um', () => {
    expect(addQuantities({ qty: 500, unit: 'g' }, { qty: 1, unit: 'kg' })).toEqual({ qty: 1.5, unit: 'kg' });
    expect(addQuantities({ qty: 2, unit: 'EL' }, { qty: 1, unit: 'EL' })).toEqual({ qty: 3, unit: 'EL' });
    expect(addQuantities({ qty: 200, unit: 'ml' }, { qty: 1, unit: 'l' })).toEqual({ qty: 1.2, unit: 'l' });
    expect(addQuantities({ qty: 2, unit: '' }, { qty: 3, unit: 'Stk.' })).toBeNull(); // „2“ vs „3 Stk.“ bleiben getrennt
    expect(addQuantities({ qty: 200, unit: 'g' }, { qty: 1, unit: 'l' })).toBeNull();
    expect(addQuantities({ qty: null, unit: '' }, { qty: 5, unit: '' })).toBeNull();
  });

  it('skaliert Rezepte nach Portionen und verteilt Kosten', () => {
    const add = recipeToShopping(
      { id: 'r1', title: 'Pasta', servings: 2, totalCost: 6, ingredients: [{ name: 'Nudeln', qty: 250, unit: 'g', price: null }, { name: 'Sahne', qty: 200, unit: 'ml', price: null }] },
      4,
    );
    expect(add.map(a => a.qty)).toEqual([500, 400]);
    expect(add.map(a => a.estCost)).toEqual([6, 6]);
  });

  it('plant Zusammenführung mit bestehender Liste und zwischen neuen Positionen', () => {
    const existing = [{ id: 's1', name: 'Tomaten', key: 'tomate', qty: 2, unit: '', group: 'Obst & Gemüse', checked: false, have: false, estCost: 1, sources: [], createdBy: A, createdAt: 1, updatedAt: 1 }];
    const plans = planMerge(existing, [
      { name: 'Tomate', qty: 3, unit: '', estCost: 1.5, source: { id: 'r1', title: 'Shakshuka' } },
      { name: 'Mehl', qty: 200, unit: 'g', estCost: null, source: null },
      { name: 'Mehl', qty: 0.3, unit: 'kg', estCost: null, source: null },
    ]);
    expect(plans).toHaveLength(2);
    expect(plans[0]).toMatchObject({ kind: 'update', id: 's1', qty: 5, estCost: 2.5 });
    expect(plans[1]).toMatchObject({ kind: 'create', addition: { name: 'Mehl', qty: 500, unit: 'g' }, group: 'Vorrat & Trockenware' });
  });

  it('ordnet Warengruppen zu und summiert Kosten', () => {
    expect(guessGroup('Olivenöl')).toBe('Gewürze & Saucen');
    expect(guessGroup('Hähnchenbrust')).toBe('Fleisch & Fisch');
    expect(guessGroup('Mozzarella')).toBe('Kühlregal');
    expect(guessGroup('Zitrone')).toBe('Obst & Gemüse');
    expect(guessGroup('Irgendwas')).toBe('Sonstiges');
    const t = shoppingTotals([
      { id: 'a', name: 'x', key: 'x', qty: 1, unit: '', group: 'Sonstiges', checked: false, have: false, estCost: 2, sources: [], createdBy: A, createdAt: 1, updatedAt: 1 },
      { id: 'b', name: 'y', key: 'y', qty: 1, unit: '', group: 'Sonstiges', checked: true, have: false, estCost: 3, sources: [], createdBy: A, createdAt: 1, updatedAt: 1 },
    ]);
    expect(t).toEqual({ open: 1, done: 1, estOpen: 2, estAll: 5 });
  });
});

describe('Statistik & Ranking', () => {
  const e1 = entry({ title: 'Ramen', date: '2026-10-01', ratedBy: [A, B], totalCost: 12, servings: 2, prepMinutes: 40, cuisine: 'Japanisch', expectations: { [A]: 6, [B]: 6 } });
  const e2 = entry({ title: 'Toast', date: '2026-11-02', ratedBy: [A, B], totalCost: 2, servings: 2, prepMinutes: 5, category: 'Snack' });
  const e3 = entry({ title: 'Kuchen', date: '2026-11-05', ratedBy: [A], category: 'Dessert' });
  const ratings = [
    rating(e1.id, A, uniform(9)), rating(e1.id, B, uniform(8)),
    rating(e2.id, A, uniform(4)), rating(e2.id, B, uniform(7)),
    rating(e3.id, A, uniform(10), false),
  ];
  const scored = scoreEntries([e1, e2, e3], ratings, A, [A, B], criteria);

  it('liefert Überblick, Übereinstimmung und Bestwert', () => {
    const o = overview(scored, A, B, criteria);
    expect(o.tested).toBe(3);
    expect(o.revealed).toBe(2);
    expect(o.best?.entry.title).toBe('Ramen');
    expect(o.avgScore).toBeCloseTo((8.5 + 5.5) / 2, 10);
    expect(o.totalSpend).toBe(14);
    expect(o.avgCostPerServing).toBeCloseTo(3.5, 10);
    expect(o.avgDiff).toBeCloseTo(2, 10);
    expect(o.agreement).toBe(80);
    expect(o.perPerson[A]?.avg).toBeCloseTo(6.5, 10);
    expect(o.monthly.map(m => m.key)).toEqual(['2026-10', '2026-11']);
  });

  it('sortiert Rankings richtig und aktualisiert sie bei neuen Bewertungen', () => {
    expect(ranking('overall', scored, A, B).map(r => r.scored.entry.title)).toEqual(['Ramen', 'Toast']);
    expect(ranking('cheapest', scored, A, B)[0]?.scored.entry.title).toBe('Toast');
    expect(ranking('fastest', scored, A, B)[0]?.scored.entry.title).toBe('Toast');
    expect(ranking('disagree', scored, A, B)[0]?.value).toBeCloseTo(3, 10);
    expect(ranking('surprise', scored, A, B)[0]?.value).toBeCloseTo(2.5, 10);
    expect(ranking('fails', scored, A, B)[0]?.scored.entry.title).toBe('Toast');
    // Kuchen wird enthüllt → neues Ranking
    const later = scoreEntries([e1, e2, { ...e3, ratedBy: [A, B] }], [...ratings.slice(0, 4), rating(e3.id, A, uniform(10)), rating(e3.id, B, uniform(10))], A, [A, B], criteria);
    expect(ranking('overall', later, A, B)[0]?.scored.entry.title).toBe('Kuchen');
  });

  it('Erfolge werden aus Daten abgeleitet (Demo zählt nicht)', () => {
    const st = achievementStatus({ list: scored, bucket: [], me: A, partner: B });
    expect(st.find(a => a.def.id === 'first-bite')).toMatchObject({ unlocked: true, unlockedAt: '2026-10-01' });
    expect(st.find(a => a.def.id === 'explorer')).toMatchObject({ unlocked: false, progress: 3 });
    const demoOnly = scoreEntries([entry({ demo: true })], [], A, [A, B], criteria);
    expect(achievementStatus({ list: demoOnly, bucket: [], me: A, partner: B }).some(a => a.unlocked)).toBe(false);
    const perfect = scoreEntries([{ ...e1 }], [rating(e1.id, A, uniform(8)), rating(e1.id, B, uniform(8))], A, [A, B], criteria);
    expect(achievementStatus({ list: perfect, bucket: [], me: A, partner: B }).find(a => a.def.id === 'perfect-match')?.unlocked).toBe(true);
  });

  it('Challenges sind deterministisch und zeitraumbezogen', () => {
    const c1 = currentChallenges(scored, 'duo1', new Date(2026, 10, 3));
    const c2 = currentChallenges(scored, 'duo1', new Date(2026, 10, 4));
    expect(c1).toHaveLength(2);
    expect(c1[0]?.def.id).toBe(c2[0]?.def.id);
    expect(c1[1]?.period).toBe('month');
    expect(isoWeek(new Date(2026, 0, 1)).key).toBe('2026-W01');
    expect(isoWeek(new Date(2027, 0, 1)).key).toBe('2026-W53');
    expect(isoWeek(new Date(2026, 11, 2))).toEqual({ key: '2026-W49', start: '2026-11-30', end: '2026-12-06' });
  });

  it('Wrapped-Karten für einen Monat', () => {
    expect(wrappedPeriods(scored)).toEqual(['2026', '2026-11', '2026-10']);
    const cards = buildWrapped('2026-11', scored, [], { me: 'Ana', partner: 'Ben', duo: 'Wir' }, { me: A, partner: B }, criteria);
    expect(cards[0]?.id).toBe('intro');
    expect(cards.find(c => c.id === 'count')?.big).toBe('2');
    expect(cards.at(-1)?.id).toBe('outro');
  });
});

describe('Einladungen, Links, Roulette', () => {
  it('erzeugt sichere Einladungscodes ohne verwechselbare Zeichen', () => {
    const codes = new Set(Array.from({ length: 500 }, () => generateInviteCode()));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(new RegExp(`^[${INVITE_ALPHABET}]{12}$`));
    const c = generateInviteCode();
    expect(normalizeInviteCode(formatInviteCode(c).toLowerCase())).toBe(c);
    expect(normalizeInviteCode(`https://x.example/#/join/${c}`)).toBe(c);
    expect(normalizeInviteCode('ABC')).toBeNull();
    expect(normalizeInviteCode('OOOO-IIII-1111')).toBeNull();
  });

  it('erkennt Plattformen und entfernt Tracking', () => {
    const shared = 'Schau mal 😍 https://www.tiktok.com/@chef/video/123?is_from_webapp=1&sender_device=pc.';
    const url = extractUrl(shared)!;
    expect(url).toBe('https://www.tiktok.com/@chef/video/123?is_from_webapp=1&sender_device=pc');
    expect(detectPlatform(url)).toBe('TikTok');
    expect(cleanUrl(url)).toBe('https://www.tiktok.com/@chef/video/123');
    expect(detectPlatform('https://youtu.be/abc')).toBe('YouTube');
    expect(detectPlatform('https://www.instagram.com/reel/x/?igsh=1')).toBe('Instagram');
    expect(titleHint('', 'https://www.chefkoch.de/rezepte/123/cremige-feta-pasta.html')).toBe('Cremige Feta Pasta');
    expect(titleHint('Baked Feta Pasta #viral https://x.y', 'https://x.y')).toBe('Baked Feta Pasta');
  });

  it('filtert Roulette-Kandidaten', () => {
    const b1 = bucketSchema.parse({ id: 'b1', title: 'Cloud Bread', estCost: 5, prepMinutes: 30, category: 'Backen', createdBy: A, createdAt: 1, updatedAt: 1 });
    const b2 = bucketSchema.parse({ id: 'b2', title: 'Sushi Bake', estCost: 25, prepMinutes: 60, category: 'Hauptgericht', createdBy: A, createdAt: 1, updatedAt: 1 });
    const e = entry({ title: 'Fav', favoriteBy: [A], totalCost: 8 });
    const sc = scoreEntries([e], [], A, [A, B], criteria);
    expect(rouletteCandidates({ maxBudget: 10, maxMinutes: null, category: null, mode: 'untested' }, [b1, b2], sc, A).map(c => c.id)).toEqual(['b1']);
    expect(rouletteCandidates({ maxBudget: null, maxMinutes: null, category: null, mode: 'favorites' }, [b1, b2], sc, A).map(c => c.id)).toEqual([e.id]);
    expect(rouletteCandidates({ maxBudget: null, maxMinutes: 45, category: null, mode: 'all' }, [b1, b2], sc, A)).toHaveLength(2);
    expect(pickRandom([1, 2, 3], () => 0.999)).toBe(3);
    expect(pickRandom([], () => 0)).toBeNull();
  });
});

describe('Modell, Backup, Changelog', () => {
  it('validiert Einträge und berechnet Kosten pro Portion', () => {
    expect(entrySchema.safeParse({ id: 'x', title: '', date: '2026-01-01', category: 'a', createdBy: A, createdAt: 1, updatedAt: 1, updatedBy: A }).success).toBe(false);
    expect(entrySchema.safeParse({ id: 'x', title: 'a', date: '2026-01-01', category: 'a', links: ['javascript:alert(1)'], createdBy: A, createdAt: 1, updatedAt: 1, updatedBy: A }).success).toBe(false);
    expect(costPerServing(10, 3)).toBe(3.33);
    expect(costPerServing(null, 3)).toBeNull();
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('lehnt fremde/beschädigte Sicherungen ab und plant Wiederherstellung ohne Überschreiben', () => {
    expect(parseBackup('{').ok).toBe(false);
    expect(parseBackup('{"format":"x"}').ok).toBe(false);
    const e1 = entry({ photoIds: ['p1'] });
    const e2 = entry();
    const backup = {
      format: BACKUP_FORMAT, version: 1, exportedAt: 1, appVersion: '1.0.0',
      duo: { name: 'Wir', criteria }, members: [],
      entries: [e1, e2], ratings: [rating(e1.id, A, uniform(5)), rating(e1.id, B, uniform(5))],
      bucket: [], shopping: [],
      images: [{ id: 'p1', mime: 'image/jpeg', data: 'AAAA', w: 1, h: 1 }, { id: 'p1_t', mime: 'image/jpeg', data: 'AAAA', w: 1, h: 1 }],
    };
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const plan = planRestore(parsed.backup, { entries: new Set([e2.id]), bucket: new Set(), shopping: new Set(), images: new Set(), ratings: new Set() }, A);
    expect(plan.entries.map(e => e.id)).toEqual([e1.id]);
    expect(plan.ratings).toHaveLength(1);
    expect(plan.skipped.foreignRatings).toBe(1);
    expect(plan.images.map(i => i.id)).toEqual(['p1', 'p1_t']);
  });

  it('zeigt Release-Notes pro Version genau einmal', () => {
    expect(compareVersions('1.10.0', '1.9.3')).toBeGreaterThan(0);
    expect(unseenReleases(null, '1.0.0')).toEqual([]);
    expect(unseenReleases('1.0.0', '1.0.0')).toEqual([]);
    const log = [{ ...CHANGELOG[0]!, version: '1.1.0' }, CHANGELOG[0]!];
    expect(unseenReleases('1.0.0', '1.1.0', log).map(r => r.version)).toEqual(['1.1.0']);
    expect(CHANGELOG[0]?.version).toBe(process.env.npm_package_version ?? CHANGELOG[0]?.version);
  });
});

import { parseIngredientLine } from '../../src/core/shopping';
describe('Zutaten-Parser', () => {
  it('erkennt Mengen, Brüche und Einheiten', () => {
    expect(parseIngredientLine('200 g Mehl')).toEqual({ name: 'Mehl', qty: 200, unit: 'g' });
    expect(parseIngredientLine('- 1/2 TL Salz')).toEqual({ name: 'Salz', qty: 0.5, unit: 'TL' });
    expect(parseIngredientLine('1 1/2 EL Olivenöl')).toEqual({ name: 'Olivenöl', qty: 1.5, unit: 'EL' });
    expect(parseIngredientLine('2 Eier')).toEqual({ name: 'Eier', qty: 2, unit: '' });
    expect(parseIngredientLine('½ Bund Petersilie')).toEqual({ name: 'Petersilie', qty: 0.5, unit: 'Bund' });
    expect(parseIngredientLine('1,5 l Milch')).toEqual({ name: 'Milch', qty: 1.5, unit: 'l' });
    expect(parseIngredientLine('Salz und Pfeffer')).toEqual({ name: 'Salz und Pfeffer', qty: null, unit: '' });
    expect(parseIngredientLine('   ')).toBeNull();
    expect(parseIngredientLine('3 Gurken')).toEqual({ name: 'Gurken', qty: 3, unit: '' });
  });
});
