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
  expect(reducePuzzle(restored!, { type: 'undo' })).toMatchObject({
    x: start.x,
    y: start.y,
    pieces: start.pieces,
    moves: 0,
    grab: null,
  });
});
