import { z } from 'zod';
import { dialogueStory } from '../domain/dialogue';
import { episodes, reflections, type EpisodeId } from '../domain/episodes';
import { levels, type LevelDefinition } from '../domain/levels';
import {
  isWall,
  recoveryThreshold,
  type PuzzleState,
  type Room,
} from '../domain/puzzle';
import { isWordId, type WordId } from '../domain/wordbook';

export const CHECKPOINT_VERSION = 1;
export const MAX_CHECKPOINT_BYTES = 256 * 1024;
const index = z.number().int().nonnegative().safe();
const text = z.string().max(512);
const id = z.string().min(1).max(128);
const episode = z.custom<EpisodeId>(
  (value) => typeof value === 'string' && Object.hasOwn(episodes, value),
);
const word = z.custom<WordId>(
  (value) => typeof value === 'string' && isWordId(value),
);
const position = { x: index, y: index };
const participant = z.enum(['lumi', 'tik', 'marta', 'iva', 'sana', 'lev']);
const object = z.object({
  id,
  noun: text,
  label: text,
  color: z.enum(['green', 'red']).optional(),
  count: z.literal(2).optional(),
  display: z.enum(['card', 'record']).optional(),
  detail: z.enum(['drops', 'wet-wheel', 'wheel', 'knot', 'seam']).optional(),
  caption: text.optional(),
  illustration: z
    .enum([
      'lumi',
      'tik',
      'marta',
      'robots',
      'travellers',
      'nora',
      'younger',
      'parcel',
      'key',
      'umbrella',
      'bag',
      'crate',
    ])
    .optional(),
});
const room = z.object({
  ...position,
  stage: index,
  levelId: id,
  layoutRevision: index,
  facing: z.enum(['up', 'down', 'left', 'right']),
  pieces: z
    .array(
      z.discriminatedUnion('kind', [
        z.object({ ...position, id, kind: z.literal('crate') }),
        z.object({ ...position, id, kind: z.literal('word'), word: text }),
      ]),
    )
    .max(100),
  moves: index,
  completed: z.boolean(),
  deliveredItem: z.boolean(),
  messages: z
    .array(
      z.object({
        speaker: participant,
        recipient: participant,
        subject: participant.optional(),
        authorLabel: text.optional(),
        audienceLabel: text.optional(),
        object: object.pick({ id: true, noun: true, label: true }).optional(),
        text,
        question: z.boolean().optional(),
        reply: text.optional(),
      }),
    )
    .max(100),
  inventory: z
    .array(object.extend({ location: z.enum(['bag', 'door']) }))
    .max(100),
  reference: z
    .object({
      objects: z
        .array(
          object.extend({
            location: z.enum(['table', 'selected', 'bag', 'door']),
          }),
        )
        .max(100),
      indicatedId: id.nullable(),
      knownIds: z.array(id).max(100),
    })
    .nullable(),
});
const puzzle = room.extend({
  episode,
  explanations: z.array(id).max(32),
  history: z.array(room).max(12),
  attempts: z
    .array(
      z.object({
        form: z.enum([
          'valid',
          'incomplete',
          'order',
          'article',
          'mismatch',
          'agreement',
        ]),
        explanation: text.optional(),
        inReadingFrame: z.boolean(),
        goal: z.boolean(),
        referentId: id.optional(),
        words: z.array(text).max(32),
        levelId: id,
      }),
    )
    .max(12),
  recovery: z
    .record(
      id,
      z.object({
        failures: z.number().int().min(1).max(recoveryThreshold),
        checked: z.boolean(),
      }),
    )
    .optional(),
  hintUsed: z.boolean(),
});
const resume = z.object({
  screen: z.enum(['workshop', 'station-road']),
  gardenArrival: z.literal(true).optional(),
  gardenFinale: z.enum(['garden-road', 'garden-finale']).optional(),
  walking: z.boolean(),
  conversation: z.enum(['meet', 'rule', 'task', 'success']).nullable(),
  line: index,
});
export type ResumePoint = z.infer<typeof resume>;
const checkpoint = z.object({
  active: episode,
  rooms: z.array(puzzle).max(Object.keys(episodes).length),
  unlockedEpisodes: z.array(episode).max(Object.keys(episodes).length),
  completedEpisodes: z.array(episode).max(Object.keys(episodes).length),
  completedChapters: z.array(z.enum(['workshop', 'station'])).max(2),
  encounteredWords: z.array(word).max(512),
  resume,
});
type StoredRoom = z.infer<typeof room>;
export type JourneyProgress = {
  active: EpisodeId;
  rooms: PuzzleState[];
  unlockedEpisodes: readonly EpisodeId[];
  completedEpisodes: readonly EpisodeId[];
  completedChapters: readonly ('workshop' | 'station')[];
  encounteredWords: readonly WordId[];
};

function storeRoom({
  x,
  y,
  stage,
  definition,
  facing,
  pieces,
  moves,
  completed,
  deliveredItem,
  messages,
  inventory,
  reference,
}: Room) {
  return {
    x,
    y,
    stage,
    levelId: definition.id,
    layoutRevision: definition.revision,
    facing,
    pieces,
    moves,
    completed,
    deliveredItem,
    messages,
    inventory,
    reference,
  };
}

export function encodeCheckpoint(
  progress: JourneyProgress,
  resume: ResumePoint,
) {
  const active = progress.active;
  const encoded = {
    ...progress,
    resume,
    rooms: progress.rooms.map((puzzle) => ({
      ...storeRoom(puzzle),
      episode: puzzle.episode,
      explanations: puzzle.explanations.slice(-32),
      history: puzzle.history
        .slice(puzzle.episode === active ? -12 : -2)
        .map(storeRoom),
      attempts: puzzle.attempts.slice(-12),
      recovery: Object.keys(puzzle.recovery).length
        ? puzzle.recovery
        : undefined,
      hintUsed: puzzle.hintUsed,
    })),
  };
  if (
    new TextEncoder().encode(JSON.stringify(encoded)).byteLength <=
    MAX_CHECKPOINT_BYTES
  )
    return encoded;
  return {
    ...encoded,
    rooms: encoded.rooms.map((room) => ({
      ...room,
      history: [],
      attempts: room.attempts.slice(-2),
    })),
  };
}

function restoreRoom(stored: StoredRoom, episode: EpisodeId): Room | null {
  const { levelId, layoutRevision, ...fields } = stored;
  const rootDefinition = levels[episode];
  let definition: LevelDefinition | undefined = rootDefinition;
  for (let stage = 0; stage < fields.stage && definition; stage++)
    definition = definition.continuation;
  const layout = definition;
  if (
    !layout ||
    layout.id !== levelId ||
    layout.revision !== layoutRevision ||
    isWall(fields, layout) ||
    fields.pieces.some((piece) => isWall(piece, layout)) ||
    new Set(fields.pieces.map(({ id }) => id)).size !== fields.pieces.length
  )
    return null;
  if (episode === 'chapter-03-04') {
    // This pair stays in place. Refresh its caption to match the current scene.
    const authored = layout.reference?.objects.find(
      ({ id }) => id === 'far-boxes',
    );
    const saved = fields.reference?.objects.find(
      ({ id }) => id === 'far-boxes',
    );
    if (authored && saved) saved.label = authored.label;
  }
  return { ...fields, episode, definition: layout, rootDefinition };
}

export function decodeCheckpoint(payload: unknown) {
  const parsed = checkpoint.safeParse(payload);
  if (!parsed.success) return null;
  const { rooms, ...progress } = parsed.data;
  if (
    !progress.unlockedEpisodes.includes('cat') ||
    !progress.unlockedEpisodes.includes(progress.active) ||
    (progress.resume.gardenArrival &&
      (progress.resume.screen !== 'workshop' ||
        progress.resume.gardenFinale !== undefined ||
        !progress.completedChapters.includes('station') ||
        !progress.unlockedEpisodes.includes('chapter-03-01') ||
        progress.completedEpisodes.includes('chapter-03-01') ||
        rooms.some(({ episode }) => episode === 'chapter-03-01'))) ||
    (progress.resume.gardenFinale !== undefined &&
      (progress.resume.screen !== 'workshop' ||
        !progress.completedEpisodes.includes('chapter-03-16'))) ||
    progress.completedEpisodes.some(
      (episode) => !progress.unlockedEpisodes.includes(episode),
    ) ||
    new Set(rooms.map(({ episode }) => episode)).size !== rooms.length ||
    !rooms.some(({ episode }) => episode === progress.active)
  )
    return null;
  const restored: PuzzleState[] = [];
  for (const {
    episode,
    explanations,
    attempts,
    recovery,
    hintUsed,
    history: prior,
    ...saved
  } of rooms) {
    if (!progress.unlockedEpisodes.includes(episode)) return null;
    const current = restoreRoom(saved, episode);
    const history = prior.map((state) => restoreRoom(state, episode));
    if (!current || history.some((state) => state === null)) return null;
    const choices =
      episode === 'cat' ? [] : reflections[episode].choices.map(({ id }) => id);
    const restoredExplanations = explanations.map((id) =>
      choices.find((choice) => choice === id),
    );
    if (restoredExplanations.some((choice) => choice === undefined))
      return null;
    if (
      episode === progress.active &&
      progress.resume.conversation &&
      progress.resume.line >=
        dialogueStory(current, progress.resume.conversation).lines.length
    )
      return null;
    restored.push({
      ...current,
      grab: null,
      history: history.filter((state) => state !== null),
      explanations: restoredExplanations.filter(
        (choice) => choice !== undefined,
      ),
      attempts,
      recovery: recovery ?? {},
      hintUsed,
      feedback: 'start',
      revision: 0,
    });
  }
  return { ...progress, rooms: restored };
}
