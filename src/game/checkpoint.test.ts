import { expect, it } from 'vitest';
import { createPuzzle, reducePuzzle } from '../domain/puzzle';
import { decodeCheckpoint, encodeCheckpoint } from './checkpoint';

it('round-trips both positions and undo history without restoring an active grip', () => {
  const start = createPuzzle('choiceKey');
  const held = reducePuzzle(start, { type: 'grab' });
  const moved = reducePuzzle(held, { type: 'move', direction: 'left' });
  expect(moved).toMatchObject({ moves: 1, grab: { wordId: 'key' } });

  const payload = encodeCheckpoint(
    {
      active: 'choiceKey',
      rooms: [moved],
      unlockedEpisodes: ['cat', 'choiceKey'],
      completedEpisodes: [],
      completedChapters: [],
      encounteredWords: [],
    },
    { screen: 'workshop', walking: false, conversation: null, line: 0 },
  );
  expect(payload.rooms[0]).not.toHaveProperty('grab');
  const restored = decodeCheckpoint(payload)?.rooms[0];
  expect(restored).toMatchObject({
    x: moved.x,
    y: moved.y,
    pieces: moved.pieces,
    moves: 1,
    grab: null,
  });
  expect(restored?.history).toHaveLength(1);
  expect(restored?.recovery).toEqual({});
  expect(reducePuzzle(restored!, { type: 'undo' })).toMatchObject({
    x: start.x,
    y: start.y,
    pieces: start.pieces,
    moves: 0,
    grab: null,
  });
});

it('preserves recovery progress independently from retained attempts', () => {
  const start = createPuzzle('choiceKey');
  const recovery = { [start.definition.id]: { failures: 3, checked: true } };
  const payload = encodeCheckpoint(
    {
      active: 'choiceKey',
      rooms: [{ ...start, recovery }],
      unlockedEpisodes: ['cat', 'choiceKey'],
      completedEpisodes: [],
      completedChapters: [],
      encounteredWords: [],
    },
    { screen: 'workshop', walking: false, conversation: null, line: 0 },
  );
  expect(decodeCheckpoint(payload)?.rooms[0]).toMatchObject({
    attempts: [],
    recovery,
  });
});

it('restores the road to the Gardens only for a first visit after the Station', () => {
  const payload = encodeCheckpoint(
    {
      active: 'chapter-02-20',
      rooms: [createPuzzle('chapter-02-20')],
      unlockedEpisodes: ['cat', 'chapter-02-20', 'chapter-03-01'],
      completedEpisodes: ['chapter-02-20'],
      completedChapters: ['workshop', 'station'],
      encounteredWords: [],
    },
    {
      screen: 'workshop',
      gardenArrival: true,
      walking: false,
      conversation: null,
      line: 0,
    },
  );
  expect(decodeCheckpoint(payload)?.resume.gardenArrival).toBe(true);
  expect(
    decodeCheckpoint({ ...payload, completedChapters: ['workshop'] }),
  ).toBeNull();
  expect(
    decodeCheckpoint({
      ...payload,
      completedEpisodes: [...payload.completedEpisodes, 'chapter-03-01'],
    }),
  ).toBeNull();
});
