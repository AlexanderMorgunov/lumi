import { expect, it } from 'vitest';
import { chapterTwoStops } from './journey';
import { gardenLevels } from './garden-chapter';
import { createPuzzle, reducePuzzle } from './puzzle';
import { solveStation } from '../../tests/helpers/solve-station';
import { createSession } from '../game/session';
import { decodeCheckpoint, encodeCheckpoint } from '../game/checkpoint';
import {
  sharedRoute,
  waymarkPickup,
  waymarkRoute,
} from '../../tests/helpers/garden-route';
import { deviceOpen } from './garden-live';

it('solves each Garden map, including accepted alternatives, and restores the world on Undo', () => {
  for (const episode of Object.keys(
    gardenLevels,
  ) as (keyof typeof gardenLevels)[]) {
    let state = createPuzzle(episode);
    while (true) {
      const { answers, continuation } = state.definition;
      const route = state.definition.liveRoute;
      if (route) {
        const actions = route.kind === 'waymark' ? waymarkRoute : sharedRoute;
        if (route.pickup) {
          const carrying = waymarkPickup.reduce(reducePuzzle, state);
          const saved = encodeCheckpoint(
            {
              active: episode,
              rooms: [carrying],
              unlockedEpisodes: ['cat', episode],
              completedEpisodes: [],
              completedChapters: [],
              encounteredWords: [],
            },
            { screen: 'workshop', walking: false, conversation: null, line: 0 },
          );
          const restored = decodeCheckpoint(saved)?.rooms[0];
          expect(restored?.definition.id).toBe(state.definition.id);
          expect(restored?.deliveredItem).toBe(true);
          expect(reducePuzzle(restored!, { type: 'undo' }).deliveredItem).toBe(
            false,
          );
          expect(
            waymarkRoute
              .slice(waymarkPickup.length)
              .reduce(reducePuzzle, restored!).completed,
          ).toBe(true);
        }
        const result = actions.reduce(reducePuzzle, state);
        expect(result.completed, state.definition.id).toBe(true);
        expect(reducePuzzle(result, { type: 'undo' }).completed).toBe(false);
        if (!continuation) break;
        state = reducePuzzle(result, { type: 'continue' });
        continue;
      }
      for (const answer of answers.filter(({ goal }) => !goal)) {
        const attempt = solveStation(state, answer.words).reduce(
          (next, direction) => reducePuzzle(next, { type: 'move', direction }),
          state,
        );
        const result = reducePuzzle(attempt, { type: 'apply' });
        expect(result.completed).toBe(false);
        expect(result.attempts.at(-1)?.form).toBe('valid');
        expect(result.reference).toEqual(attempt.reference);
      }
      for (const answer of answers.filter(({ goal }) => goal).slice(1)) {
        const attempt = solveStation(state, answer.words).reduce(
          (next, direction) => reducePuzzle(next, { type: 'move', direction }),
          state,
        );
        const result = reducePuzzle(attempt, { type: 'apply' });
        expect(
          result.completed,
          `${state.definition.id} ${answer.words.join(' ')}`,
        ).toBe(true);
      }
      const goal = answers.find(({ goal }) => goal)!;
      const assembled = solveStation(state, goal.words).reduce(
        (next, direction) => reducePuzzle(next, { type: 'move', direction }),
        state,
      );
      const completed = reducePuzzle(assembled, { type: 'apply' });
      expect(completed.completed).toBe(true);
      expect(completed.messages.at(-1)?.speaker).toBe(
        state.definition.message?.speaker,
      );
      const undone = reducePuzzle(completed, { type: 'undo' });
      expect(undone.reference).toEqual(assembled.reference);
      expect(undone.messages).toEqual(assembled.messages);
      if (!continuation) break;
      state = reducePuzzle(completed, { type: 'continue' });
    }
  }
});

it('closes empty gates, switches each gate from the frame and picks up the lamp reversibly', () => {
  const level = gardenLevels['chapter-03-09'].continuation!.continuation!;
  const state = createPuzzle('chapter-03-09', level);
  const doors = (room: typeof state) =>
    level.liveRoute!.devices.map((d) => deviceOpen(d, room.pieces));
  expect(doors(state)).toEqual([false, false]);
  expect(doors(reducePuzzle(state, waymarkPickup[0]!))).toEqual([true, false]);
  const picked = waymarkPickup.reduce(reducePuzzle, state);
  expect(picked.deliveredItem).toBe(true);
  expect(reducePuzzle(picked, { type: 'undo' }).deliveredItem).toBe(false);
  const exited = waymarkRoute.reduce(reducePuzzle, state);
  expect(doors(exited)).toEqual([false, true]);
  expect(exited.completed).toBe(true);
});

it('lets the shared Open tile control each device independently and both together', () => {
  const level =
    gardenLevels['chapter-03-15'].continuation!.continuation!.continuation!;
  const state = createPuzzle('chapter-03-15', level);
  const devices = (room: typeof state) =>
    level.liveRoute!.devices.map((d) => deviceOpen(d, room.pieces));
  expect(devices(state)).toEqual([false, false]);
  expect(devices(reducePuzzle(state, sharedRoute[0]!))).toEqual([true, false]);
  const center = sharedRoute.slice(0, 4).reduce(reducePuzzle, state);
  expect(devices(center)).toEqual([true, true]);
  const right = reducePuzzle(center, { type: 'move', direction: 'right' });
  expect(devices(right)).toEqual([false, true]);
  expect(devices(reducePuzzle(right, { type: 'undo' }))).toEqual([true, true]);
});

it('unlocks the gardens when restoring a completed station from checkpoint schema 1', () => {
  const station = chapterTwoStops.flatMap(({ ids }) => [...ids]);
  const old = {
    active: 'chapter-02-20' as const,
    rooms: [createPuzzle('chapter-02-20')],
    unlockedEpisodes: ['cat' as const, ...station],
    completedEpisodes: station,
    completedChapters: ['workshop', 'station'] as const,
    encounteredWords: [],
  };
  const resume = {
    screen: 'workshop',
    walking: false,
    conversation: null,
    line: 0,
  } as const;
  const progress = decodeCheckpoint(encodeCheckpoint(old, resume));
  expect(progress).not.toBeNull();
  const session = createSession();
  expect(session.enterEpisode('chapter-03-01')).toBe(false);
  session.restoreCheckpoint(progress!);
  expect(session.getSnapshot().completedChapters).toEqual([
    'workshop',
    'station',
  ]);
  expect(session.enterEpisode('chapter-03-01')).toBe(true);
  expect(session.enterEpisode('chapter-03-02')).toBe(false);
  const newCheckpoint = decodeCheckpoint(
    encodeCheckpoint(session.checkpoint()!, resume),
  );
  expect(
    newCheckpoint?.rooms.find(({ episode }) => episode === 'chapter-03-01')
      ?.reference?.objects[0]?.detail,
  ).toBe('drops');
});

it('uses the current location caption for boxes saved before the floor layout', () => {
  const id = 'chapter-03-04';
  const room = reducePuzzle(createPuzzle(id), {
    type: 'move',
    direction: 'left',
  });
  const saved = encodeCheckpoint(
    {
      active: id,
      rooms: [room],
      unlockedEpisodes: ['cat', id],
      completedEpisodes: [],
      completedChapters: [],
      encounteredWords: [],
    },
    { screen: 'workshop', walking: true, conversation: null, line: 0 },
  );
  const farBoxesIn = (state: Pick<typeof room, 'reference'>) =>
    state.reference?.objects.find(({ id }) => id === 'far-boxes');
  const savedRoom = saved.rooms[0]!;
  for (const state of [savedRoom, ...savedRoom.history]) {
    farBoxesIn(state)!.label = 'Дальняя полка · два сырых ящика';
  }

  const restored = decodeCheckpoint(saved)?.rooms[0];
  expect(farBoxesIn(restored!)?.label).toBe(
    'У дальней стены · два сырых ящика',
  );
  const undone = reducePuzzle(restored!, { type: 'undo' });
  expect(farBoxesIn(undone)?.label).toBe('У дальней стены · два сырых ящика');
});
