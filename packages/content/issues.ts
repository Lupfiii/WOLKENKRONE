// Lesbare, deutsche Validierungsmeldungen für Show-Projekte (Editoren, Import).
import type { ZodIssue } from 'zod';
import { projectSchema, type Project } from '../contracts/index.js';
import { placeholderCount } from './generator.js';

export interface ProjectIssue { path: (string | number)[]; where: string; message: string; level: 'error' | 'warning' }

const FIELD: Record<string, string> = {
  name: 'Name', title: 'Titel', intro: 'Einleitung', prompt: 'Frage', options: 'Antworten', points: 'Punkte', lore: 'Sage', trials: 'Prüfungen',
  timeLimitSec: 'Zeit', goal: 'Aufgabe', target: 'Ziel', questions: 'Fragen', id: 'ID', teams: 'Teams', islands: 'Inseln', answer: 'Lösung',
  realm: 'Reich', chest: 'Truhe', position: 'Lage', accent: 'Farbe', hue: 'Farbton', rules: 'Regeln', tagline: 'Untertitel', correct: 'Richtige Antwort',
};

export function where(project: Partial<Project>, path: (string | number)[]): string {
  const parts: string[] = [];
  for (let index = 0; index < path.length; index++) {
    const key = path[index], next = path[index + 1];
    if (key === 'islands' && typeof next === 'number') { parts.push(`Insel ${next + 1}${project.islands?.[next]?.name ? ` „${project.islands[next].name}“` : ''}`); index++; continue; }
    if (key === 'trials' && typeof next === 'number') { parts.push(`Prüfung ${next + 1}`); index++; continue; }
    if (key === 'questions' && typeof next === 'number') { parts.push(`Frage ${next + 1}`); index++; continue; }
    if (key === 'teams' && typeof next === 'number') { parts.push(`Team ${next + 1}`); index++; continue; }
    if (typeof key === 'string') parts.push(FIELD[key] ?? key);
  }
  return parts.join(' › ') || 'Show';
}

const german = (issue: ZodIssue): string => {
  if (issue.code === 'too_small') return issue.type === 'string' ? (Number(issue.minimum) <= 1 ? 'darf nicht leer sein' : `mindestens ${String(issue.minimum)} Zeichen`) : issue.type === 'array' ? `mindestens ${String(issue.minimum)} Einträge` : `mindestens ${String(issue.minimum)}`;
  if (issue.code === 'too_big') return issue.type === 'string' ? `höchstens ${String(issue.maximum)} Zeichen` : issue.type === 'array' ? `höchstens ${String(issue.maximum)} Einträge` : `höchstens ${String(issue.maximum)}`;
  if (issue.code === 'invalid_string') return issue.message.includes('Kleinbuchstaben') ? issue.message : 'ungültiges Format';
  if (issue.code === 'invalid_type') return issue.received === 'undefined' ? 'fehlt' : 'falscher Typ';
  return issue.message;
};

/** Fehler (Schema) und Warnungen (Platzhalter, fehlende Lage) eines Projekts. */
export function projectIssues(project: Project): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  const parsed = projectSchema.safeParse(project);
  if (!parsed.success) for (const issue of parsed.error.issues) issues.push({ path: issue.path, where: where(project, issue.path), message: german(issue), level: 'error' });
  const placeholders = placeholderCount(project);
  if (placeholders) issues.push({ path: ['islands'], where: 'Fragen', message: `${placeholders} Platzhalterfragen – bitte aus der Datenbank ziehen oder bearbeiten.`, level: 'warning' });
  project.islands.forEach((island, index) => {
    if (!island.position) issues.push({ path: ['islands', index, 'position'], where: where(project, ['islands', index]), message: 'keine Kartenlage gesetzt (automatische Anordnung).', level: 'warning' });
  });
  return issues;
}
