import { expect, test, type Page } from '@playwright/test';
import { createPuzzle } from '../src/domain/puzzle';
import { encodeCheckpoint } from '../src/game/checkpoint';
import { observeFilmAudio } from './helpers/film-audio';
import { field } from './helpers/workshop';

async function openRoad(page: Page) {
  await page.goto('/tests/fixtures/station.html');
  await page.getByRole('button', { name: /Карта фонарей/ }).click();
  await page
    .getByRole('combobox', { name: 'Глава путешествия' })
    .selectOption('1');
  await page.getByRole('button', { name: /^Эпизод 1: Имя/ }).click();
  await page.getByRole('button', { name: 'Перейти к эпизоду' }).click();
  return page.getByRole('region', { name: 'Дорога к станции' });
}

test('the road film plays with captions, respects visibility, then enters the station', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await observeFilmAudio(page);
  const road = await openRoad(page);
  const video = road.locator('video');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  await expect(road).toBeFocused();
  const activeMusic = () =>
    page.evaluate(
      () => window.soundscapeProbe.sources.filter((s) => s.active).length,
    );
  await expect.poll(activeMusic).toBe(1);
  const clip = await video.elementHandle();
  await video.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 7.15;
  });
  const subtitle = road.locator('.film-caption');
  await expect(subtitle).toHaveText('Люми и Тик вышли на мокрую тропу.');
  await expect(subtitle).toBeInViewport();
  await page.screenshot({ path: info.outputPath('road-film.png') });
  if (info.project.name === 'mobile') {
    await page.setViewportSize({ width: 568, height: 320 });
    await expect(road.getByRole('button', { name: 'Пауза' })).toBeInViewport();
    await expect(subtitle).toBeInViewport();
    await page.screenshot({ path: info.outputPath('road-film-landscape.png') });
  }

  async function setHidden(value: boolean) {
    await page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  }
  await setHidden(true);
  const resume = page.getByRole('button', { name: 'Продолжить', exact: true });
  await expect(resume).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Пропустить ролик' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'К карте фонарей', exact: true }),
  ).toBeDisabled();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.paused))
    .toBe(true);
  await expect.poll(activeMusic).toBe(0);
  await setHidden(false);
  await expect(resume).toBeEnabled();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.paused))
    .toBe(true);
  await video.evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.2;
  });
  await resume.click();
  await expect(field(page)).toHaveAttribute('data-level-id', 'chapter-02-01');
  await expect(
    page.getByRole('region', { name: 'Разговор с Тиком' }),
  ).toBeVisible();
  await expect(road).toHaveCount(0);
  expect(
    await clip?.evaluate(
      (v: HTMLVideoElement) => v.paused && !v.getAttribute('src'),
    ),
  ).toBe(true);
});

test('unavailable video presents the story and still lets the player enter the station', async ({
  page,
}) => {
  await page.route('**/video/station-arrival-v2.mp4', (route) => route.abort());
  await openRoad(page);
  const menu = page.getByRole('dialog', {
    name: 'Пауза ролика «Дорога к станции»',
  });
  await expect(menu.getByRole('alert')).toContainText(
    'Не удалось загрузить ролик.',
  );
  await expect(menu.locator('.cutscene-story')).toContainText(
    'Кот остался греться у окна.',
  );
  await expect(
    menu.getByRole('checkbox', { name: 'Голос рассказчика' }),
  ).toHaveCount(0);
  await menu.getByRole('button', { name: 'Продолжить игру' }).click();
  await expect(field(page)).toHaveAttribute('data-level-id', 'chapter-02-01');
});

test('an existing road checkpoint opens the film and saves station entry through the host', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const checkpoint = encodeCheckpoint(
    {
      active: 'chapterFinale',
      rooms: [createPuzzle('chapterFinale')],
      unlockedEpisodes: ['cat', 'chapterFinale', 'chapter-02-01'],
      completedEpisodes: ['chapterFinale'],
      completedChapters: ['workshop'],
      encounteredWords: [],
    },
    { screen: 'station-road', walking: false, conversation: null, line: 0 },
  );
  await page.addInitScript((payload) => {
    const key = 'fixture-released-checkpoint';
    if (window === window.top && !sessionStorage.getItem(key))
      sessionStorage.setItem(
        key,
        JSON.stringify({ revision: 1, schemaVersion: 1, payload }),
      );
  }, checkpoint);
  await page.goto('/tests/fixtures/host.html?checkpoints');
  const game = page.frameLocator('iframe');
  const resume = game.getByRole('button', { name: 'Продолжить путешествие' });
  const road = game.getByRole('region', { name: 'Дорога к станции' });
  await resume.click();
  await expect(road).toBeVisible();
  await game.getByRole('button', { name: 'Пропустить ролик' }).click();
  const station = game.locator('[data-level-id="chapter-02-01"]');
  await expect(station).toBeVisible();
  await page.waitForFunction(() => {
    const saved = JSON.parse(
      sessionStorage.getItem('fixture-released-checkpoint') ?? 'null',
    );
    return (
      saved?.payload.active === 'chapter-02-01' &&
      saved.payload.resume.screen === 'workshop'
    );
  });
  await page.reload();
  await resume.click();
  await expect(station).toBeVisible();
  await expect(road).toHaveCount(0);
});
