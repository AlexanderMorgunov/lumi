import type { GameMethods } from '@dayenglish/game-sdk';
import {
  CHECKPOINT_VERSION,
  MAX_CHECKPOINT_BYTES,
  decodeCheckpoint,
  encodeCheckpoint,
} from '../game/checkpoint';
import type { JourneyProgress, ResumePoint } from '../game/checkpoint';
import type { PlatformConnection } from './dayenglish';

const slotId = '0';
type SaveInput = GameMethods['save.write']['input'];
type Restore = NonNullable<ReturnType<typeof decodeCheckpoint>>;
const readError =
  'Не удалось прочитать сохранение. Новые действия останутся в этой сессии.';
const writeError = 'Не удалось сохранить новую контрольную точку.';
const conflict =
  'Сохранение изменилось в другой сессии. Откройте игру заново, чтобы продолжить.';

export function createCheckpointAccess(
  restore: (progress: Restore) => void,
  report: (message: string) => void,
) {
  let connection: PlatformConnection | null = null;
  let revision = 0;
  let savedJson = '';
  let pending: { request: SaveInput; json: string } | null = null;
  let desired: { payload: unknown; json: string } | null = null;
  let writing = false;
  let generation = 0;

  async function pump() {
    const sdk = connection;
    const launch = generation;
    if (!sdk || writing) return;
    writing = true;
    try {
      while (generation === launch && (pending || desired)) {
        if (!pending && desired) {
          if (desired.json === savedJson) break;
          pending = {
            request: {
              slotId,
              baseRevision: revision,
              operationId: crypto.randomUUID(),
              schemaVersion: CHECKPOINT_VERSION,
              payload: desired.payload,
            },
            json: desired.json,
          };
        }
        const operation = pending;
        if (!operation) break;
        let retries = 0;
        while (generation === launch) {
          try {
            const result = await sdk.request('save.write', operation.request, {
              timeoutMs: 3000,
            });
            if (generation !== launch) return;
            if (
              result?.status !== 'local_saved' ||
              result.revision !== revision + 1
            ) {
              connection = null;
              report(writeError);
              return;
            }
            revision = result.revision;
            savedJson = operation.json;
            pending = null;
            report('');
            break;
          } catch (error) {
            if (generation !== launch) return;
            const code =
              error instanceof Error && 'code' in error ? error.code : null;
            if (
              code !== 'timeout' &&
              code !== 'rate_limit' &&
              code !== 'busy'
            ) {
              connection = null;
              report(code === 'conflict' ? conflict : writeError);
              return;
            }
            if (retries === 2) {
              report(writeError);
              return;
            }
            await new Promise((resolve) =>
              setTimeout(resolve, 250 * ++retries),
            );
          }
        }
      }
    } finally {
      if (generation === launch) writing = false;
    }
  }

  return {
    async start(sdk: PlatformConnection) {
      const launch = ++generation;
      connection = null;
      revision = 0;
      savedJson = '';
      desired = null;
      pending = null;
      writing = false;
      try {
        const saved = await sdk.request(
          'save.load',
          { slotId },
          { timeoutMs: 5000 },
        );
        if (launch !== generation) return;
        if (saved !== null) {
          if (
            saved?.schemaVersion !== CHECKPOINT_VERSION ||
            !Number.isSafeInteger(saved.revision) ||
            saved.revision < 1
          )
            throw new Error('Unsupported save schema');
          const progress = decodeCheckpoint(saved.payload);
          if (!progress) throw new Error('Invalid save payload');
          revision = saved.revision;
          savedJson = JSON.stringify(saved.payload);
          restore(progress);
        }
        connection = sdk;
        report('');
      } catch {
        if (launch === generation) report(readError);
      }
    },
    record(progress: JourneyProgress, resume: ResumePoint) {
      if (!connection) return;
      const payload = encodeCheckpoint(progress, resume);
      const json = JSON.stringify(payload);
      if (new TextEncoder().encode(json).byteLength > MAX_CHECKPOINT_BYTES) {
        report(writeError);
        return;
      }
      desired = { payload, json };
      void pump();
    },
    stop() {
      generation++;
      connection = null;
    },
  };
}

export type CheckpointAccess = ReturnType<typeof createCheckpointAccess>;
