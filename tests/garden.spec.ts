import { expect, test, type Page } from '@playwright/test';
import { gardenLevels, gardenReflections } from '../src/domain/garden-chapter';
import {
  createPuzzle,
  reducePuzzle,
  type Direction,
} from '../src/domain/puzzle';
import { solveStation } from './helpers/solve-station';
import { field } from './helpers/workshop';
import { chapterThreeStops, chapterTwoStops } from '../src/domain/journey';
import { encodeCheckpoint } from '../src/game/checkpoint';
import { dialogueStory } from '../src/domain/dialogue';
import { observeFilmAudio } from './helpers/film-audio';
import { sharedRoute, waymarkRoute } from './helpers/garden-route';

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

test('plays all sixteen garden episodes with real moves, live gates and scenery changes', async ({
  page,
}, info) => {
  test.setTimeout(480000);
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
  await expect(page.locator('.garden-map .lantern-stop')).toHaveCount(16);
  await page
    .locator('.garden-map-art')
    .evaluate((image: HTMLImageElement) => image.decode());
  const lampHeights = await page
    .locator('.garden-map .road-lamp')
    .evaluateAll((lamps) =>
      lamps.map((lamp) => lamp.getBoundingClientRect().height),
    );
  expect(lampHeights).toHaveLength(16);
  expect(lampHeights[0]).toBeGreaterThan(lampHeights[15]!);
  await page.screenshot({ path: info.outputPath('garden-map.png') });
  if (mobile) {
    await page.setViewportSize({ width: 568, height: 320 });
    const overlaps = await page
      .locator('.garden-map .lantern-stop')
      .evaluateAll((stops) => {
        const bounds = stops.map((stop) => stop.getBoundingClientRect());
        return bounds.some((a, i) =>
          bounds
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top),
            ),
        );
      });
    expect(overlaps).toBe(false);
    await page.getByRole('button', { name: /^Эпизод 16:/ }).tap();
    await expect(page.locator('.episode-preview')).toContainText('ЭПИЗОД 16');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await page.getByRole('button', { name: /^Эпизод 1: Под стеклом/ }).click();
  await expect(
    page.getByRole('button', { name: 'Эпизод пока закрыт' }),
  ).toBeDisabled();
  entered = true;
  await page.getByRole('button', { name: 'DEV · Открыть эпизод' }).click();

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
        state.definition.setting!,
      );
      if (
        state.definition.id === 'chapter-03-01' ||
        state.definition.id === 'chapter-03-05'
      ) {
        await page.screenshot({ path: info.outputPath(`${id}-dialogue.png`) });
      }
      const route = state.definition.liveRoute;
      if (route) {
        await dialogueAction(page, 'Выйти на поле');
        if (route.kind === 'shared-open') {
          await expect(
            page
              .getByLabel('Команды пазов слева направо')
              .locator('[lang="en"]'),
          ).toHaveText(['Open the gate', 'Open both', 'Open the box']);
        }
        const deviceStatus = page.getByLabel('Состояние устройств');
        await expect(deviceStatus).toContainText('закрыта');
        const actions = route.kind === 'waymark' ? waymarkRoute : sharedRoute;
        for (const [index, action] of actions.entries()) {
          if (action.type === 'move') {
            if (mobile)
              await page
                .getByRole('button', {
                  name: labels[action.direction],
                  exact: true,
                })
                .tap();
            else await page.keyboard.press(arrows[action.direction]);
          } else if (action.type === 'grab') {
            if (mobile)
              await page
                .getByRole('button', { name: /Захват|Отпустить/ })
                .tap();
            else await page.keyboard.press('e');
          }
          if (index === 0) {
            await expect(deviceStatus).toContainText('открыта');
            await page.screenshot({
              path: info.outputPath(`${route.kind}.png`),
            });
            const undo = page.getByRole('button', { name: /Отмена/ });
            if (mobile) await undo.tap();
            else await undo.click();
            await expect(deviceStatus).not.toContainText('открыта');
            if (mobile)
              await page
                .getByRole('button', { name: 'Вверх', exact: true })
                .tap();
            else await page.keyboard.press('ArrowUp');
            await expect(deviceStatus).toContainText('открыта');
          }
          if (route.kind === 'shared-open' && index === 3) {
            await expect(page.getByLabel('Автор сообщения')).toContainText(
              'шагни на клетку с отражателем',
            );
          }
        }
        state = actions.reduce(reducePuzzle, state);
        expect(state.completed).toBe(true);
        if (route.kind === 'shared-open') {
          await expect(field(page)).toHaveAttribute('data-scenery', 'lit-gate');
          await page.screenshot({ path: info.outputPath('garden-signal.png') });
        }
        break;
      }
      const question = state.definition.message?.question;
      const send = question ? 'Задать вопрос' : 'Передать сообщение';
      await dialogueAction(
        page,
        question ? 'Собрать вопрос' : 'Собрать сообщение',
      );
      await expect(
        page.getByRole('button', { name: new RegExp(send) }),
      ).toBeEnabled();
      if (state.definition.id === 'chapter-03-12') {
        await page.getByRole('button', { name: 'Журнал', exact: true }).click();
        await page.getByText('Правило сообщения', { exact: true }).click();
        await expect(page.getByRole('dialog')).toContainText('У кого-то есть', {
          ignoreCase: true,
        });
        await page.getByRole('button', { name: 'Вернуться к полю' }).click();
      }
      if (!state.stage)
        await page.screenshot({ path: info.outputPath(`${id}-field.png`) });
      const words = state.definition.answers.find(({ goal }) => goal)!.words;
      for (const direction of solveStation(state, words)) {
        if (mobile)
          await page
            .getByRole('button', { name: labels[direction], exact: true })
            .tap();
        else await page.keyboard.press(arrows[direction]);
      }
      await expect(page.getByLabel('Слова в рамке чтения')).toHaveText(
        words.join(' ') + (question ? '?' : ''),
      );
      await page.getByRole('button', { name: new RegExp(send) }).click();
      if (state.definition.id === 'chapter-03-01-key') {
        await expect(page.locator('.cat-dialogue')).toContainText(
          'на ушке ключа выбито колесо',
        );
        await page.screenshot({
          path: info.outputPath('garden-key-stamp.png'),
        });
      }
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
    if (id === 'chapter-03-01') {
      await expect(dialogue.getByRole('heading')).toContainText(
        'Тик вытер ключ',
      );
      const choices = dialogue.locator('.meaning-check');
      await choices.getByRole('button', { name: 'wet', exact: true }).click();
      await expect(choices.getByRole('status')).toContainText(
        'пока на нём были капли',
      );
      await expect(
        dialogue.getByRole('button', { name: 'Следующий эпизод' }),
      ).toHaveCount(0);
    }
    if (id === 'chapter-03-16') {
      await dialogue
        .getByRole('button', {
          name: reflection.choices.find(({ id }) => id !== reflection.correct)!
            .label,
          exact: true,
        })
        .click();
      await expect(
        dialogue.getByRole('button', { name: 'Смотреть финал главы' }),
      ).toHaveCount(0);
    }
    await dialogue
      .getByRole('button', {
        name: reflection.choices.find(({ id }) => id === reflection.correct)!
          .label,
        exact: true,
      })
      .click();
    if (id === 'chapter-03-01') {
      await expect(
        dialogue.locator('.meaning-check').getByRole('status'),
      ).toContainText('The key is dry.');
      await page.screenshot({ path: info.outputPath('garden-dry-answer.png') });
    }
    await dialogueAction(
      page,
      id === 'chapter-03-16' ? 'Вернуться к полю' : 'Следующий эпизод',
    );
  }
  await expect(page.getByLabel('Автор сообщения')).toContainText(
    'Сады указателей пройдены',
  );
  await expect(page.getByLabel('Предметы на сцене')).toContainText(
    'в сумке Люми',
  );
  await page.getByRole('button', { name: 'Огни на тропе к мельнице' }).click();
  await dialogueAction(page, 'Смотреть финал главы');
  const road = page.getByRole('region', { name: 'Дорога к мельнице' });
  await expect(road).toBeVisible();
  const video = road.locator('video');
  const voice = road.getByRole('button', { name: 'Голос рассказчика' });
  await expect(video).toHaveJSProperty('muted', false);
  await voice.click();
  await expect(voice).toHaveAttribute('aria-pressed', 'false');
  await expect(video).toHaveJSProperty('muted', true);
  await voice.click();
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  await expect(video).toHaveJSProperty('muted', false);
  if (mobile) {
    await expect(
      road.getByRole('button', { name: 'Воспроизвести' }),
    ).toBeVisible();
    await road.getByRole('button', { name: 'Пропустить ролик' }).tap();
  } else {
    await expect(video).toHaveJSProperty('paused', false);
  }
  await expect(page.getByRole('heading', { name: /в работе/ })).toBeFocused({
    timeout: 20000,
  });
  entered = false;
  await page.getByRole('button', { name: 'К карте фонарей' }).click();
  await expect(page.locator('.garden-map .lantern-stop.completed')).toHaveCount(
    16,
  );
  await expect(page.locator('.garden-map')).toContainText('Глава пройдена');
  await page.getByRole('button', { name: 'Финал главы' }).click();
  await expect(page.getByRole('heading', { name: /в работе/ })).toBeFocused();
  await page.getByRole('button', { name: 'Смотреть ролик ещё раз' }).click();
  await expect(road).toBeVisible();
  expect(errors).toEqual([]);
  expect(audioRequests.length).toBeGreaterThan(0);
  expect(
    audioRequests.every((url) => url.endsWith('/blue-dusk-dialogue-v1.mp3')),
  ).toBe(true);
});

test('resumes the Garden film and completion through the SDK and recovers from missing media', async ({
  page,
}) => {
  await observeFilmAudio(page);
  const id = 'chapter-03-16';
  const chapter = chapterThreeStops.flatMap(({ ids }) => [...ids]);
  let room = createPuzzle(id);
  while (true) {
    const words = room.definition.answers.find(({ goal }) => goal)!.words;
    for (const direction of solveStation(room, words))
      room = reducePuzzle(room, { type: 'move', direction });
    room = reducePuzzle(room, { type: 'apply' });
    if (!room.definition.continuation) break;
    room = reducePuzzle(room, { type: 'continue' });
  }
  const payload = encodeCheckpoint(
    {
      active: id,
      rooms: [{ ...room, explanations: [gardenReflections[id].correct] }],
      unlockedEpisodes: ['cat', ...chapter],
      completedEpisodes: chapter,
      completedChapters: ['workshop', 'station'],
      encounteredWords: [],
    },
    {
      screen: 'workshop',
      walking: false,
      conversation: 'success',
      line: dialogueStory(room, 'success').lines.length - 1,
    },
  );
  await page.addInitScript((payload) => {
    const key = 'fixture-released-checkpoint';
    if (window === window.top && !sessionStorage.getItem(key))
      sessionStorage.setItem(
        key,
        JSON.stringify({ revision: 1, schemaVersion: 1, payload }),
      );
  }, payload);
  await page.goto('/tests/fixtures/host.html?checkpoints');
  const game = page.frameLocator('iframe');
  const resume = game.getByRole('button', { name: 'Продолжить путешествие' });
  const road = game.getByRole('region', { name: 'Дорога к мельнице' });
  const play = road.getByRole('button', { name: 'Воспроизвести' });
  const skip = road.getByRole('button', { name: 'Пропустить ролик' });
  const video = road.locator('video');
  const finale = game.getByRole('heading', { name: /в работе/ });
  const activeMusic = () =>
    video.evaluate(
      (element) =>
        element.ownerDocument.defaultView?.soundscapeProbe.sources.filter(
          ({ active }) => active,
        ).length,
    );
  const saved = (stage: string) =>
    page.waitForFunction(
      (stage) =>
        JSON.parse(
          sessionStorage.getItem('fixture-released-checkpoint') ?? 'null',
        )?.payload.resume.gardenFinale === stage,
      stage,
    );
  const hostEvent = (type: 'paused' | 'resumed') =>
    page.evaluate((type) => {
      document.querySelector('iframe')?.contentWindow?.postMessage(
        {
          channel: 'dayenglish.game',
          version: 1,
          launchId: 'fixture-launch',
          type: 'event',
          event: { type },
        },
        location.origin,
      );
    }, type);

  await resume.click();
  await game.getByRole('button', { name: 'Смотреть финал главы' }).click();
  await expect(road).toBeVisible();
  await saved('garden-road');
  await page.reload();
  await resume.click();
  await expect(video).toHaveJSProperty('currentTime', 0);
  await play.click();
  await expect(video).toHaveJSProperty('paused', false);
  await expect.poll(activeMusic).toBe(1);
  await hostEvent('paused');
  await expect(video).toHaveJSProperty('paused', true);
  await expect.poll(activeMusic).toBe(0);
  await expect(skip).toBeDisabled();
  await hostEvent('resumed');
  await expect(play).toBeEnabled();
  await expect(video).toHaveJSProperty('paused', true);
  await skip.click();
  await expect(finale).toBeVisible();
  await saved('garden-finale');
  await page.reload();
  await resume.click();
  await expect(finale).toBeFocused();
  await expect(road).toHaveCount(0);

  await page.route('**/video/garden-finale-voiced-v1.mp4', (route) =>
    route.abort(),
  );
  await game.getByRole('button', { name: 'Смотреть ролик ещё раз' }).click();
  await expect(game.getByText('Ролик сейчас недоступен.')).toBeVisible();
  await game.getByRole('button', { name: 'К карте фонарей' }).click();
  await expect(game.locator('.garden-map .lantern-stop.completed')).toHaveCount(
    16,
  );
  await game
    .getByRole('combobox', { name: 'Глава путешествия' })
    .selectOption('3');
  await expect(game.locator('.overview-future')).toContainText('ГОТОВИТСЯ');
});

test('opens the gardens from a released save and restores a new part through the host SDK', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  const road = game.getByRole('region', { name: 'Дорога в Сады указателей' });
  await game.getByRole('button', { name: /Карта фонарей/ }).click();
  await game
    .getByRole('combobox', { name: 'Глава путешествия' })
    .selectOption('2');
  await game
    .getByRole('button', { name: /^Эпизод 1: Под стеклом.*Доступен/ })
    .click();
  await game.getByRole('button', { name: 'Перейти к эпизоду' }).click();
  await expect(
    road.getByRole('button', { name: 'Смотреть историю' }),
  ).toBeVisible();
  await page.waitForFunction(() => {
    const saved = JSON.parse(
      sessionStorage.getItem('fixture-released-checkpoint') ?? 'null',
    );
    return saved?.payload.resume.gardenArrival === true;
  });
  await page.reload();
  await game.getByRole('button', { name: 'Продолжить путешествие' }).click();
  await expect(road.locator('video')).toHaveJSProperty('currentTime', 0);
  await road.getByRole('button', { name: 'Пропустить ролик' }).click();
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
    return (
      !saved?.payload.resume.gardenArrival &&
      saved?.payload.rooms.some(
        (room: { levelId: string }) => room.levelId === 'chapter-03-01-key',
      )
    );
  });
  await page.reload();
  await game.getByRole('button', { name: 'Продолжить путешествие' }).click();
  await expect(
    game.locator('[data-level-id="chapter-03-01-key"]'),
  ).toBeVisible();
  await expect(game.getByLabel('Автор сообщения')).toContainText('Люми → Тик');
});

test('unlocks episode six for a save made at the previous end of the chapter', async ({
  page,
}) => {
  const id = 'chapter-03-05';
  let room = createPuzzle(id);
  while (true) {
    const words = room.definition.answers.find(({ goal }) => goal)!.words;
    room = solveStation(room, words).reduce(
      (state, direction) => reducePuzzle(state, { type: 'move', direction }),
      room,
    );
    room = reducePuzzle(room, { type: 'apply' });
    if (!room.definition.continuation) break;
    room = reducePuzzle(room, { type: 'continue' });
  }
  const earlier = [
    'chapter-03-01',
    'chapter-03-02',
    'chapter-03-03',
    'chapter-03-04',
    id,
  ] as const;
  const checkpoint = encodeCheckpoint(
    {
      active: id,
      rooms: [{ ...room, explanations: [gardenReflections[id].correct] }],
      unlockedEpisodes: ['cat', ...earlier],
      completedEpisodes: earlier,
      completedChapters: ['workshop', 'station'],
      encounteredWords: [],
    },
    {
      screen: 'workshop',
      walking: false,
      conversation: 'success',
      line: dialogueStory(room, 'success').lines.length - 1,
    },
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
  await game.getByRole('button', { name: 'Продолжить путешествие' }).click();
  await game.getByRole('button', { name: 'Следующий эпизод' }).click();
  await expect(game.locator('[data-level-id="chapter-03-06"]')).toBeVisible();
  await page.waitForFunction(() => {
    const saved = JSON.parse(
      sessionStorage.getItem('fixture-released-checkpoint') ?? 'null',
    );
    return saved?.payload.active === 'chapter-03-06';
  });
  await page.reload();
  await game.getByRole('button', { name: 'Продолжить путешествие' }).click();
  await expect(game.locator('[data-level-id="chapter-03-06"]')).toBeVisible();
});
