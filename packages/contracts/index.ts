import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9-]+$/).max(64);
const name = z.string().trim().min(1).max(64);
export const teamId = z.enum(['a', 'b']);
const team = z.object({ name, color: z.string().regex(/^#[0-9a-f]{6}$/i) });
export const realmSchema = z.enum(['forest', 'desert', 'sakura', 'asgard', 'xibalba', 'olympus', 'citadel']);
export const qualitySchema = z.enum(['cinema', 'low', 'static']);
export const scenerySchema = z.object({
  revealMs: z.number().int().min(200).max(5000).default(1600),
  flagMs: z.number().int().min(200).max(5000).default(1800),
  quality: qualitySchema, accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  cameraMs: z.number().int().min(200).max(5000), zoom: z.number().min(1.2).max(4),
  atmosphere: z.number().min(0).max(1), motionSeconds: z.number().int().min(4).max(60),
});
export const defaultScenery: z.infer<typeof scenerySchema> = {
  revealMs: 1600, flagMs: 1800, quality: 'cinema', accent: '#e0bb76', cameraMs: 1800, zoom: 2.55, atmosphere: .75, motionSeconds: 12,
};
const island = z.object({
  id, name, points: z.number().int().min(1).max(1000),
  realm: realmSchema,
  hue: z.number().int().min(-180).max(180).optional(),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  position: z.object({ x: z.number().min(8).max(92), y: z.number().min(18).max(75) }).optional(),
});
export const projectSchema = z.object({
  version: z.literal(1), id, name,
  teams: z.object({ a: team, b: team }),
  scenery: scenerySchema.optional(),
  islands: z.array(island).min(2).max(12),
  rules: z.object({ earlyCapture: z.boolean(), overallTie: z.enum(['decider', 'draw']) }),
}).superRefine(({ islands }, ctx) => {
  if (new Set(islands.map(item => item.id)).size !== islands.length ||
      islands.some((item, index) => index > 0 && item.points <= islands[index - 1].points)) {
    ctx.addIssue({ code: 'custom', message: 'Insel-IDs müssen eindeutig sein und Punkte müssen ansteigen.', path: ['islands'] });
  }
});

export const sessionSchema = z.object({
  id, project: projectSchema,
  phase: z.enum(['lobby', 'intro', 'map', 'trial', 'capture', 'decider', 'ceremony', 'end']),
  paused: z.boolean(),
  active: z.number().int().nonnegative(),
  trials: z.array(teamId).max(5),
  captures: z.record(teamId),
  winner: teamId.nullable(),
  ready: z.record(z.boolean()),
  revision: z.number().int().nonnegative(),
});
export const viewSchema = z.object({
  version: z.literal(1), session: sessionSchema,
  scores: z.object({ a: z.number(), b: z.number() }),
  role: z.enum(['viewer', 'operator', 'player']),
  lanAddresses: z.array(z.string().ip({version: "v4"})).optional(),
  projects: z.array(projectSchema).optional(), joinCode: z.string().length(6).optional(),
  player: z.object({ name, team: teamId, ready: z.boolean() }).optional(),
});
const commandPayload = z.discriminatedUnion('type', [
  z.object({ type: z.literal('advance') }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('result'), team: teamId }),
  z.object({ type: z.literal('repeat') }),
  z.object({ type: z.literal('ready'), value: z.boolean() }),
  z.object({ type: z.literal('save'), project: projectSchema }),
  z.object({ type: z.literal('new'), projectId: id.optional(), confirmed: z.literal(true).optional() }),
  z.object({ type: z.literal('join'), name, team: teamId, code: z.string().length(6) }),
]);
export const commandSchema = z.object({
  version: z.literal(1), id: z.string().uuid(), sessionId: id,
  expectedRevision: z.number().int().nonnegative(), action: commandPayload,
});
export const authSchema = z.object({
  operatorKey: z.string().max(128).optional(), playerToken: z.string().length(64).optional(),
});
export const ackSchema = z.object({
  accepted: z.boolean(), revision: z.number().int(), error: z.string().optional(),
  playerToken: z.string().length(64).optional(),
});
export type Project = z.infer<typeof projectSchema>;
export type TeamId = z.infer<typeof teamId>;
export type Session = z.infer<typeof sessionSchema>;
export type View = z.infer<typeof viewSchema>;
export type Action = z.infer<typeof commandPayload>;
export type Ack = z.infer<typeof ackSchema>;
