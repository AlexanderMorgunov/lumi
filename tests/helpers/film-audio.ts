import type { Page } from '@playwright/test';

type Probe = {
  sources: { node: AudioBufferSourceNode; active: boolean; offset: number }[];
};
declare global {
  interface Window {
    soundscapeProbe: Probe;
  }
}

// Observe actual decoded audio and when its sources start and stop.
export async function observeFilmAudio(page: Page) {
  await page.addInitScript(() => {
    window.soundscapeProbe = { sources: [] };
    const create = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const node = create.call(this);
      const entry = { node, active: false, offset: 0 };
      window.soundscapeProbe.sources.push(entry);
      const start = node.start.bind(node);
      const stop = node.stop.bind(node);
      node.start = (when, offset, duration) => {
        entry.active = true;
        entry.offset = offset ?? 0;
        start(when, offset, duration);
      };
      node.stop = (when) => {
        entry.active = false;
        stop(when);
      };
      node.addEventListener('ended', () => {
        entry.active = false;
      });
      return node;
    };
  });
}
