import { expect, it, vi } from 'vitest';
import type { GameMethods, Save } from '@dayenglish/game-sdk';
import { createSession } from '../game/session';
import {
  decodeCheckpoint,
  encodeCheckpoint,
  type ResumePoint,
} from '../game/checkpoint';
import type { PlatformConnection } from './dayenglish';
import { createCheckpointAccess } from './checkpoints';

const resume: ResumePoint = {
  screen: 'workshop',
  walking: false,
  conversation: null,
  line: 0,
};

function fixture(initial: Save | null = null) {
  let stored = initial;
  let nextError: Error | undefined;
  const write = vi.fn(async (input: GameMethods['save.write']['input']) => {
    if (stored?.operationId !== input.operationId) {
      expect(input.baseRevision).toBe(stored?.revision ?? 0);
      stored = {
        revision: input.baseRevision + 1,
        operationId: input.operationId,
        schemaVersion: input.schemaVersion,
        payload: input.payload,
      };
    }
    if (nextError) {
      const error = nextError;
      nextError = undefined;
      throw error;
    }
    return { status: 'local_saved', revision: stored.revision };
  });
  const request = vi.fn(
    async (method: string, input: GameMethods['save.write']['input']) => {
      if (method === 'save.load') return stored;
      if (method === 'save.write') return write(input);
      throw Error('Unexpected method: ' + method);
    },
  ) as unknown as PlatformConnection['request'];
  const sdk = { request } as PlatformConnection;
  return {
    sdk,
    write,
    get: () => stored,
    loseNextReply() {
      nextError = Object.assign(new Error('timeout'), { code: 'timeout' });
    },
  };
}

it('records and restores the board, route, words and undo across sessions', async () => {
  const host = fixture();
  const session = createSession();
  const save = createCheckpointAccess(session.restoreCheckpoint, vi.fn());
  await save.start(host.sdk);
  session.dispatch({ type: 'move', direction: 'up' });
  session.dispatch({ type: 'apply' });
  expect(session.enterEpisode('key')).toBe(true);
  session.dispatch({ type: 'move', direction: 'left' });
  save.record(session.checkpoint()!, resume);
  await vi.waitFor(() => expect(host.get()?.revision).toBe(1));
  save.stop();

  const reopened = createSession();
  const restored = vi.fn(reopened.restoreCheckpoint);
  await createCheckpointAccess(restored, vi.fn()).start(host.sdk);
  expect(restored).toHaveBeenCalledWith(expect.objectContaining({ resume }));
  const state = reopened.getSnapshot();
  expect(state.room).toMatchObject({ episode: 'key', moves: 1 });
  expect(state.completedEpisodes).toEqual(['cat']);
  expect(state.encounteredWords).toContain('key');
  reopened.dispatch({ type: 'undo' });
  expect(reopened.getSnapshot().room.moves).toBe(0);
  expect(reopened.enterEpisode('cat')).toBe(true);
  expect(reopened.getSnapshot().room.completed).toBe(true);
});

it('replays the same operation after a lost acknowledgement before writing newer progress', async () => {
  const host = fixture();
  const session = createSession();
  const save = createCheckpointAccess(session.restoreCheckpoint, vi.fn());
  await save.start(host.sdk);
  host.loseNextReply();
  session.dispatch({ type: 'move', direction: 'left' });
  save.record(session.checkpoint()!, resume);
  session.dispatch({ type: 'move', direction: 'up' });
  save.record(session.checkpoint()!, resume);
  await vi.waitFor(() => expect(host.get()?.revision).toBe(2), {
    timeout: 2000,
  });
  expect(host.write).toHaveBeenCalledTimes(3);
  expect(host.write.mock.calls[0]).toEqual(host.write.mock.calls[1]);
  expect(host.write.mock.calls[2]?.[0].baseRevision).toBe(1);
  expect(decodeCheckpoint(host.get()?.payload)?.rooms[0]?.moves).toBe(2);
  save.stop();
});

it('keeps newer schemas and invalid layouts intact, and excludes development previews', async () => {
  const session = createSession();
  const payload = encodeCheckpoint(session.checkpoint()!, resume);
  for (const [schemaVersion, data] of [
    [2, payload] as const,
    [
      1,
      { ...payload, rooms: payload.rooms.map((room) => ({ ...room, x: 99 })) },
    ] as const,
  ]) {
    const host = fixture({
      revision: 1,
      schemaVersion,
      payload: data,
      operationId: 'existing',
    });
    const report = vi.fn();
    const restore = vi.fn();
    const save = createCheckpointAccess(restore, report);
    await save.start(host.sdk);
    save.record(session.checkpoint()!, resume);
    expect(restore).not.toHaveBeenCalled();
    expect(host.write).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledWith(
      expect.stringContaining('Не удалось прочитать'),
    );
  }
  expect(session.enterEpisode('key', { developmentPreview: true })).toBe(true);
  expect(session.checkpoint()).toBeNull();
});
