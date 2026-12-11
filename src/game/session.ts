import { createPuzzle, reducePuzzle } from '../domain/puzzle';
import type { PuzzleAction, PuzzleState } from '../domain/puzzle';
import type { EpisodeId, MeaningChoice } from '../domain/episodes';
import {
  nextEpisodes,
  nextJourneyEpisode,
  reflections,
} from '../domain/episodes';
import { roomTerms, type WordId } from '../domain/wordbook';
import type { JourneyProgress } from './checkpoint';

export type PauseReason =
  | 'user'
  | 'hidden'
  | 'platform'
  | 'assets'
  | 'overlay'
  | 'presentation'
  | 'listening'
  | 'dialogue';
export type SessionSnapshot = {
  room: PuzzleState;
  paused: boolean;
  closed: boolean;
  externallyPaused: boolean;
  assetsBlocked: boolean;
  sceneSuspended: boolean;
  unlockedEpisodes: readonly EpisodeId[];
  completedEpisodes: readonly EpisodeId[];
  // Compatibility flag for the workshop; new consumers use completedChapters.
  chapterCompleted: boolean;
  completedChapters: readonly ('workshop' | 'station')[];
  encounteredWords: readonly WordId[];
  view: {
    grid: boolean;
    foreground: boolean;
    beacon: boolean;
    animations: boolean;
    reducedMotion: boolean;
  };
};

export function createSession() {
  const initialRoom = createPuzzle();
  let snapshot: SessionSnapshot = {
    room: initialRoom,
    paused: false,
    closed: false,
    externallyPaused: false,
    assetsBlocked: false,
    sceneSuspended: false,
    unlockedEpisodes: ['cat'],
    completedEpisodes: [],
    chapterCompleted: false,
    completedChapters: [],
    encounteredWords: roomTerms(initialRoom).sort(),
    view: {
      grid: true,
      foreground: true,
      beacon: false,
      animations: true,
      reducedMotion: false,
    },
  };
  const reasons = new Set<PauseReason>();
  const listeners = new Set<() => void>();
  const rooms = new Map<EpisodeId, PuzzleState>();
  let developmentRun = false;
  function publish(next: SessionSnapshot) {
    const additions = roomTerms(next.room).filter(
      (word) => !next.encounteredWords.includes(word),
    );
    snapshot = {
      ...next,
      // Discovery belongs to the journey, not to an undoable room snapshot.
      encounteredWords: additions.length
        ? [...next.encounteredWords, ...additions].sort()
        : next.encounteredWords,
      externallyPaused:
        next.closed || reasons.has('platform') || reasons.has('hidden'),
      assetsBlocked: reasons.has('assets'),
      // Dialogue pauses puzzle input; its character presentation may continue.
      sceneSuspended:
        next.closed || [...reasons].some((reason) => reason !== 'dialogue'),
    };
    listeners.forEach((listener) => listener());
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    checkpoint(): JourneyProgress | null {
      if (developmentRun || snapshot.closed) return null;
      return {
        active: snapshot.room.episode,
        rooms: [
          ...[...rooms.values()].filter(
            (room) => room.episode !== snapshot.room.episode,
          ),
          snapshot.room,
        ].sort((a, b) => a.episode.localeCompare(b.episode)),
        unlockedEpisodes: snapshot.unlockedEpisodes,
        completedEpisodes: snapshot.completedEpisodes,
        completedChapters: snapshot.completedChapters,
        encounteredWords: snapshot.encounteredWords,
      };
    },
    restoreCheckpoint(progress: JourneyProgress) {
      const room = progress.rooms.find(
        (room) => room.episode === progress.active,
      );
      if (snapshot.closed || !room) return;
      rooms.clear();
      for (const previous of progress.rooms) {
        if (previous !== room) rooms.set(previous.episode, previous);
      }
      const unlockedEpisodes = [...progress.unlockedEpisodes];
      if (
        progress.completedChapters.includes('station') &&
        !unlockedEpisodes.includes('chapter-03-01')
      )
        unlockedEpisodes.push('chapter-03-01');
      // Episode 05 was the end of the first Gardens build.
      if (
        progress.completedEpisodes.includes('chapter-03-05') &&
        !unlockedEpisodes.includes('chapter-03-06')
      )
        unlockedEpisodes.push('chapter-03-06');
      publish({
        ...snapshot,
        room,
        unlockedEpisodes,
        completedEpisodes: progress.completedEpisodes,
        completedChapters: progress.completedChapters,
        chapterCompleted: progress.completedChapters.includes('workshop'),
        encounteredWords: progress.encounteredWords,
      });
    },
    dispatch(action: PuzzleAction) {
      if (snapshot.paused || snapshot.closed) return;
      const room = reducePuzzle(snapshot.room, action);
      if (room !== snapshot.room)
        publish({
          ...snapshot,
          room,
          completedEpisodes:
            room.episode === 'cat' &&
            room.completed &&
            !snapshot.completedEpisodes.includes('cat')
              ? [...snapshot.completedEpisodes, 'cat']
              : snapshot.completedEpisodes,
          unlockedEpisodes:
            room.episode === 'cat' &&
            room.completed &&
            !snapshot.unlockedEpisodes.includes('key')
              ? [...snapshot.unlockedEpisodes, 'key']
              : snapshot.unlockedEpisodes,
        });
    },
    hasVisitedEpisode: (episode: EpisodeId) =>
      snapshot.room.episode === episode || rooms.has(episode),
    enterEpisode(
      episode: EpisodeId,
      { developmentPreview = false }: { developmentPreview?: boolean } = {},
    ): boolean {
      if (
        snapshot.closed ||
        snapshot.externallyPaused ||
        reasons.has('assets') ||
        (!snapshot.unlockedEpisodes.includes(episode) &&
          !(import.meta.env.DEV && developmentPreview))
      )
        return false;
      developmentRun ||= !snapshot.unlockedEpisodes.includes(episode);
      rooms.set(snapshot.room.episode, { ...snapshot.room, grab: null });
      const room = rooms.get(episode) ?? createPuzzle(episode);
      publish({
        ...snapshot,
        room: { ...room, revision: snapshot.room.revision + 1 },
      });
      return true;
    },
    explain(choice: MeaningChoice) {
      if (
        snapshot.closed ||
        snapshot.externallyPaused ||
        snapshot.room.episode === 'cat' ||
        !snapshot.room.completed ||
        snapshot.room.definition.continuation
      )
        return;
      const reflection = reflections[snapshot.room.episode];
      if (!reflection.choices.some((answer) => answer.id === choice)) return;
      const next = nextJourneyEpisode(snapshot.room.episode);
      const completedEpisodes =
        choice === reflection.correct &&
        !snapshot.completedEpisodes.includes(snapshot.room.episode)
          ? [...snapshot.completedEpisodes, snapshot.room.episode]
          : snapshot.completedEpisodes;
      const stationComplete = Object.keys(nextEpisodes)
        .filter((id) => id.startsWith('chapter-02-'))
        .every((id) => completedEpisodes.includes(id as EpisodeId));
      publish({
        ...snapshot,
        completedEpisodes,
        completedChapters:
          snapshot.room.episode === 'chapterFinale' &&
          choice === reflection.correct &&
          !snapshot.completedChapters.includes('workshop')
            ? [...snapshot.completedChapters, 'workshop']
            : stationComplete && !snapshot.completedChapters.includes('station')
              ? [...snapshot.completedChapters, 'station']
              : snapshot.completedChapters,
        chapterCompleted:
          snapshot.chapterCompleted ||
          (snapshot.room.episode === 'chapterFinale' &&
            choice === reflection.correct),
        unlockedEpisodes:
          next &&
          (next !== 'chapter-03-01' || stationComplete) &&
          choice === reflection.correct &&
          !snapshot.unlockedEpisodes.includes(next)
            ? [...snapshot.unlockedEpisodes, next]
            : snapshot.unlockedEpisodes,
        room: {
          ...snapshot.room,
          explanations: [...snapshot.room.explanations, choice],
        },
      });
    },
    continueEpisode(): boolean {
      if (
        snapshot.closed ||
        snapshot.externallyPaused ||
        reasons.has('assets') ||
        !snapshot.room.completed ||
        !snapshot.room.definition.continuation
      )
        return false;
      const room = reducePuzzle(snapshot.room, { type: 'continue' });
      publish({ ...snapshot, room });
      return true;
    },
    setPaused(reason: PauseReason, paused: boolean) {
      if (snapshot.closed) return;
      if (paused) reasons.add(reason);
      else reasons.delete(reason);
      if (
        snapshot.paused !== reasons.size > 0 ||
        snapshot.externallyPaused !==
          (reasons.has('platform') || reasons.has('hidden')) ||
        snapshot.assetsBlocked !== reasons.has('assets') ||
        snapshot.sceneSuspended !==
          [...reasons].some((reason) => reason !== 'dialogue')
      )
        publish({ ...snapshot, paused: reasons.size > 0 });
    },
    setView(view: Partial<SessionSnapshot['view']>) {
      if (snapshot.closed) return;
      publish({ ...snapshot, view: { ...snapshot.view, ...view } });
    },
    close() {
      publish({ ...snapshot, paused: true, closed: true });
    },
  };
}

export type GameSession = ReturnType<typeof createSession>;
