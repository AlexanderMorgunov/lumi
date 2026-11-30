import { expect, test, type Page } from '@playwright/test';
import { gardenLevels, gardenReflections } from '../src/domain/garden-chapter';
import {
  createPuzzle,
  reducePuzzle,
  type Direction,
} from '../src/domain/puzzle';
import { solveStation } from './helpers/solve-station';
import { field } from './helpers/workshop';
import { chapterTwoStops } from '../src/domain/journey';
import { encodeCheckpoint } from '../src/game/checkpoint';

const labels: Record<Direction, string> = {
  up: 'Вверх',
  right: 'Вправо',
  down: 'Вниз',
  left: 'Влево',
};
const arrows: Record<Direction, string> = {
  up: 'ArrowUp',
  right: 'ArrowRight',
  down: 'ArrowDown',
  left: 'ArrowLeft',
};

async function dialogueAction(page: Page, label: string) {
  const dialogue = page.locator('.cat-dialogue');
  await expect(dialogue).toBeVisible();
  const next = dialogue.getByRole('button', { name: 'Дальше', exact: true });
  while (await next.count()) await next.click();
  await dialogue.getByRole('button', { name: label, exact: true }).click();
}

test('plays all five garden episodes with real moves, changing scenery and no new audio', async ({
  page,
}, info) => {
  test.setTimeout(240000);
  const mobile = info.project.name === 'mobile';
  const errors: string[] = [];
  const audioRequests: string[] = [];
  let entered = false;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (entered && /\/audio\/(?:station|game-music)\//.test(request.url()))
      audioRequests.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Карта фонарей/ }).click();
  await page
    .getByRole('combobox', { name: 'Глава путешествия' })
    .selectOption('2');
  await expect(page.locator('.garden-map .lantern-stop')).toHaveCount(5);
  await page
    .locator('.garden-map-art')
    .evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({ path: info.outputPath('garden-map.png') });
  await page.getByRole('button', { name: /^Эпизод 1: Под стеклом/ }).click();
  await expect(
    page.getByRole('button', { name: 'Эпизод пока закрыт' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'DEV · Открыть эпизод' }).click();
  entered = true;

  for (const id of Object.keys(gardenLevels) as (keyof typeof gardenLevels)[]) {
    if (mobile && id === 'chapter-03-05')
      await page.setViewportSize({ width: 568, height: 320 });
    let state = createPuzzle(id);
    while (true) {
      await expect(field(page)).toHaveAttribute('data-scene-state', 'ready', {
        timeout: 20000,
      });
      await expect(field(page)).toHaveAttribute(
        'data-level-id',
        state.definition.id,
      );
      await expect(field(page)).toHaveAttribute(
        'data-setting',
        id === 'chapter-03-05' ? 'alley' : 'greenhouse',
      );
      if (
        state.definition.id === 'chapter-03-01' ||
        state.definition.id === 'chapter-03-05'
      ) {
        await page.screenshot({ path: info.outputPath(`${id}-dialogue.png`) });
      }
      await dialogueAction(page, 'Собрать сообщение');
      await expect(
        page.getByRole('button', { name: /Передать сообщение/ }),
      ).toBeEnabled();
      if (!state.stage)
        await page.screenshot({ path: info.outputPath(`${id}-field.png`) });
      const words = state.definition.answers.find(({ goal }) => goal)!.words;
      for (const direction of solveStation(state, words)) {
        if (mobile)
          await page
            .getByRole('button', { name: labels[direction], exact: true })
            .click();
        else await page.keyboard.press(arrows[direction]);
      }
      await expect(page.getByLabel('Слова в рамке чтения')).toHaveText(
        words.join(' '),
      );
      await page.getByRole('button', { name: /Передать сообщение/ }).click();
      state = solveStation(state, words).reduce(
        (next, direction) => reducePuzzle(next, { type: 'move', direction }),
        state,
      );
      state = reducePuzzle(state, { type: 'apply' });
      if (!state.definition.continuation) break;
      await dialogueAction(page, 'Следующая часть');
      state = reducePuzzle(state, { type: 'continue' });
    }
    const reflection = gardenReflections[id];
    const dialogue = page.locator('.cat-dialogue');
    const next = dialogue.getByRole('button', { name: 'Дальше', exact: true });
    while (await next.count()) await next.click();
    await dialogue
      .getByRole('button', {
        name: reflection.choices.find(({ id }) => id === reflection.correct)!
          .label,
        exact: true,
      })
      .click();
    await dialogueAction(
      page,
      id === 'chapter-03-05' ? 'Вернуться к полю' : 'Следующий эпизод',
    );
  }
  await expect(page.getByLabel('Автор сообщения')).toContainText(
    'Ключ с колесом теперь у Тика',
  );
  await expect(page.getByLabel('Предметы на сцене')).toContainText(
    'ключ с колесом в кармане',
  );
  expect(errors).toEqual([]);
  expect(audioRequests).toEqual([]);
});

test('opens the gardens from a released save and restores a new part through the host SDK', async ({
  page,
}) => {
  const chapter = chapterTwoStops.flatMap(({ ids }) => [...ids]);
  const checkpoint = encodeCheckpoint(
    {
      active: 'chapter-02-20',
      rooms: [createPuzzle('chapter-02-20')],
      unlockedEpisodes: ['cat', ...chapter],
      completedEpisodes: chapter,
      completedChapters: ['workshop', 'station'],
      encounteredWords: [],
    },
    { screen: 'workshop', walking: false, conversation: null, line: 0 },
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
  await game.getByRole('button', { name: /Карта фонарей/ }).click();
  await game
    .getByRole('combobox', { name: 'Глава путешествия' })
    .selectOption('2');
  await game
    .getByRole('button', { name: /^Эпизод 1: Под стеклом.*Доступен/ })
    .click();
  await game.getByRole('button', { name: 'Перейти к эпизоду' }).click();
  await expect(game.locator('[data-level-id="chapter-03-01"]')).toBeVisible();
  const dialogue = game.locator('.cat-dialogue');
  const next = dialogue.getByRole('button', { name: 'Дальше', exact: true });
  while (await next.count()) await next.click();
  await dialogue.getByRole('button', { name: 'Собрать сообщение' }).click();
  await game.getByRole('button', { name: 'Вверх', exact: true }).click();
  await game.getByRole('button', { name: /Передать сообщение/ }).click();
  while (await next.count()) await next.click();
  await dialogue.getByRole('button', { name: 'Следующая часть' }).click();
  await expect(
    game.locator('[data-level-id="chapter-03-01-key"]'),
  ).toBeVisible();
  await page.waitForFunction(() => {
    const saved = JSON.parse(
      sessionStorage.getItem('fixture-released-checkpoint') ?? 'null',
    );
    return saved?.payload.rooms.some(
      (room: { levelId: string }) => room.levelId === 'chapter-03-01-key',
    );
  });
  await page.reload();
  await game.getByRole('button', { name: 'Продолжить путешествие' }).click();
  await expect(
    game.locator('[data-level-id="chapter-03-01-key"]'),
  ).toBeVisible();
  await expect(game.getByLabel('Автор сообщения')).toContainText('Люми → Тик');
});
