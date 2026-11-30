import { expect, it } from 'vitest';
import { chapterTwoStops } from './journey';
import { gardenLevels } from './garden-chapter';
import { createPuzzle, reducePuzzle } from './puzzle';
import { solveStation } from '../../tests/helpers/solve-station';
import { createSession } from '../game/session';
import { decodeCheckpoint, encodeCheckpoint } from '../game/checkpoint';

it('separates dry/wet, distance and authorship from valid form', () => {
  for (const episode of Object.keys(
    gardenLevels,
  ) as (keyof typeof gardenLevels)[]) {
    let state = createPuzzle(episode);
    while (true) {
      const { answers, continuation } = state.definition;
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
