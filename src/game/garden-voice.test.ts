import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  dialogueSpeaker,
  dialogueStory,
  dialogueVoiceLine,
} from '../domain/dialogue';
import { gardenLevels, gardenReflections } from '../domain/garden-chapter';
import type { LevelDefinition } from '../domain/levels';
import { catVoiceClip } from './cat-voice';
import manifest from './garden-voice-manifest.json';
import cues from './garden-mouth-cues.json';

it('matches every garden dialogue and reflection to its speaker, recording and mouth cues', () => {
  const ids = new Set<string>();
  for (const episode of Object.keys(
    gardenLevels,
  ) as (keyof typeof gardenLevels)[]) {
    for (
      let definition: LevelDefinition | undefined = gardenLevels[episode];
      definition;
      definition = definition.continuation
    ) {
      const room = { episode, definition, explanations: [] };
      for (const conversation of ['task', 'success'] as const) {
        const { lines } = dialogueStory(room, conversation);
        for (const index of lines.keys()) {
          const alternatives =
            conversation === 'success' &&
            !definition.continuation &&
            index === lines.length - 1
              ? gardenReflections[episode].choices.map((choice) => [choice.id])
              : [];
          for (const explanations of [[], ...alternatives]) {
            const state = { ...room, explanations };
            const line = dialogueVoiceLine(state, conversation, index)!;
            const clip = catVoiceClip(state, conversation, index);
            expect(clip).toMatchObject({
              id: line.id,
              sourceText: line.text,
              speaker: dialogueSpeaker(state, conversation, index),
            });
            ids.add(line.id);
          }
        }
      }
    }
  }
  expect(manifest.clips.map((clip) => clip.id).sort()).toEqual([...ids].sort());
  for (const clip of manifest.clips) {
    const bytes = readFileSync('public/' + clip.file);
    const digest = createHash('sha256').update(bytes).digest('hex');
    expect(clip.audioSha256).toBe(digest);
    const cue = cues.clips.find((item) => item.file === clip.file);
    expect(cue?.audioSha256).toBe(digest);
    expect(cue?.frames).toMatch(/1/);
    expect(
      Math.abs(cue!.frames.length * cues.step - clip.duration),
    ).toBeLessThan(0.16);
  }
});
