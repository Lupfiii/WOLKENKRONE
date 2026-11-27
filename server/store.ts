import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { projectSchema, sessionSchema, teamId } from '../packages/contracts/index.js';
import { createSession } from '../packages/core/index.js';

export const newId = () => randomBytes(16).toString('hex');
export function newCode(previous?: string): string {
  let code: string;
  do { code = String(randomInt(100000, 1000000)); } while (code === previous);
  return code;
}
const storageSchema = z.object({
  version: z.literal(1), projects: z.array(projectSchema).min(1),
  session: sessionSchema, code: z.string().length(6),
  players: z.record(z.object({ id: z.string(), name: z.string(), team: teamId })),
  events: z.array(z.object({
    version: z.literal(1), id: z.string().uuid(), sessionId: z.string(), revision: z.number().int(),
    actor: z.string(), type: z.string(), timestamp: z.string(),
    resultTeam: teamId.optional(),
  })),
});
export type Storage = z.infer<typeof storageSchema>;

export function openStore(file: string, seed: unknown, templates: unknown[] = [seed]) {
  function save(state: Storage) {
    mkdirSync(dirname(file), { recursive: true });
    const temporary = file + '.tmp';
    writeFileSync(temporary, JSON.stringify(state, null, 2), { mode: 0o600, flush: true });
    renameSync(temporary, file);
  }
  const library = templates.map(template => projectSchema.parse(template));
  try {
    const state = storageSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
    for (const template of library) {
      if (!state.projects.some(project => project.id === template.id)) state.projects.push(template);
    }
    return { state, save };
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error;
    const project = projectSchema.parse(seed);
    const state: Storage = {
      version: 1, projects: library, session: createSession(newId(), project),
      code: newCode(), players: {}, events: [],
    };
    save(state);
    return { state, save };
  }
}
