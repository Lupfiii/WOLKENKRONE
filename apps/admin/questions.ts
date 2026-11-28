// Fragen der Spielleitung: eingebaute Datenbank + eigene Fragen/Fassungen (Firebase hosts/{uid}/questions).
import { useEffect, useMemo, useState } from 'react';
import { onValue, ref, remove, serverTimestamp, set } from 'firebase/database';
import { bank, bankQuestionSchema, verification, type BankQuestion } from '../../packages/content/bank/index.js';
import { firebase } from '../../packages/net/firebase.js';

export type Origin = 'builtin' | 'override' | 'custom';
export interface Entry { question: BankQuestion; origin: Origin; verified: boolean }

const path = (uid: string, id?: string) => `hosts/${uid}/questions${id ? `/${id}` : ''}`;
const builtinIds = new Set(bank.map(question => question.id));

export function useHostQuestions(uid: string) {
  const [own, setOwn] = useState<Record<string, BankQuestion>>({});
  const [ready, setReady] = useState(false);
  useEffect(() => onValue(ref(firebase().db, path(uid)), snapshot => {
    const next: Record<string, BankQuestion> = {};
    snapshot.forEach(child => {
      try {
        const parsed = bankQuestionSchema.safeParse(JSON.parse((child.val() as { json: string }).json));
        if (parsed.success) next[parsed.data.id] = parsed.data;
      } catch { /* ungültiger Eintrag wird ignoriert */ }
    });
    setOwn(next);
    setReady(true);
  }, () => setReady(true)), [uid]);

  /** Eingebaute Fragen, überlagert von eigenen Fassungen gleicher ID, plus eigene Fragen. */
  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = bank.map(question => own[question.id]
      ? { question: own[question.id], origin: 'override', verified: false }
      : { question, origin: 'builtin', verified: verification[question.id]?.ok === true });
    for (const question of Object.values(own)) if (!builtinIds.has(question.id)) list.push({ question, origin: 'custom', verified: false });
    return list;
  }, [own]);

  const save = (question: BankQuestion) => set(ref(firebase().db, path(uid, question.id)), { json: JSON.stringify(bankQuestionSchema.parse(question)), updatedAt: serverTimestamp() });
  const drop = (id: string) => remove(ref(firebase().db, path(uid, id)));
  return { entries, own, ready, save, drop };
}

export const isBuiltin = (id: string) => builtinIds.has(id);

/** Bereits in früheren Shows dieses Browsers ausgespielte Fragen (Wiederholungsschutz über Abende hinweg). */
const usedKey = (uid: string) => `wk-used-questions:${uid}`;
export function readUsed(uid: string): string[] {
  try { return JSON.parse(localStorage.getItem(usedKey(uid)) ?? '[]') as string[]; } catch { return []; }
}
export function rememberUsed(uid: string, ids: string[]) {
  try { localStorage.setItem(usedKey(uid), JSON.stringify([...new Set([...readUsed(uid), ...ids])].slice(-3000))); } catch { /* ignorieren */ }
}
export function forgetUsed(uid: string) { try { localStorage.removeItem(usedKey(uid)); } catch { /* ignorieren */ } }

/** Eindeutige, lesbare ID aus dem Fragetext. */
export function suggestId(prompt: string, taken: Set<string>) {
  const base = 'eigen-' + prompt.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 6).join('-');
  let id = (base.length > 6 ? base : 'eigen-frage').slice(0, 56);
  for (let i = 2; taken.has(id); i++) id = `${id.replace(/-\d+$/, '')}-${i}`;
  return id;
}
