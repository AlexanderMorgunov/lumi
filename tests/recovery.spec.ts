import { expect, test } from '@playwright/test';
import { field, finishTalk } from './helpers/workshop';

test('Lumi offers spoken help once and reviews the current rule without changing the board', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(src?: string) {
        super(src);
        if (!src?.endsWith('/audio/recovery/lumi-tired.mp3')) return;
        this.playbackRate = 0.5;
        Reflect.set(window, 'recoveryTestAudio', this);
        this.addEventListener('playing', () => {
          const root = document.documentElement;
          root.dataset.recoveryStarts = String(
            Number(root.dataset.recoveryStarts ?? 0) + 1,
          );
        });
      }
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Карта фонарей/ }).click();
  await page.getByRole('button', { name: /^Эпизод 5:/ }).click();
  await page
    .getByRole('button', { name: 'DEV · Открыть просьбу о ключе' })
    .click();
  await finishTalk(page, 'Начать просьбу');

  const board = field(page);
  const journal = page.getByRole('button', { name: 'Журнал', exact: true });
  await journal.click();
  await page.getByRole('button', { name: 'Управление', exact: true }).click();
  await page
    .getByRole('button', { name: 'Вернуться к полю', exact: true })
    .click();

  const key = (value: string) => board.press(value);
  for (const direction of [
    'Up',
    'Up',
    'Down',
    'Left',
    'Left',
    'Left',
    'Left',
    'Up',
    'Right',
    'Right',
    'Down',
    'Right',
    'Up',
  ])
    await key('Arrow' + direction);
  const phrase = page.getByLabel('Слова в рамке чтения');
  await expect(phrase).toHaveText('an key');
  const send = () =>
    mobile
      ? page.getByRole('button', { name: /Передать просьбу/ }).tap()
      : key('Enter');
  const help = page.getByRole('complementary', { name: 'Помощь Люми' });
  const voice = page.locator('html');
  const voicePaused = () =>
    page.evaluate(() => {
      const audio: unknown = Reflect.get(window, 'recoveryTestAudio');
      return audio instanceof HTMLAudioElement ? audio.paused : null;
    });
  const retry = async () => {
    await key('KeyE');
    await key('ArrowLeft');
    await key('ArrowRight');
    await send();
  };

  await send();
  await send();
  await send();
  await expect(help).toHaveCount(0);
  await expect(voice).not.toHaveAttribute('data-recovery-starts', '1');
  await key('KeyE');
  await key('ArrowLeft');
  await send();
  await expect(phrase).toHaveText('… key');
  await key('KeyZ');
  await send();
  await expect(help).toHaveCount(0);
  await retry();
  await expect(help).toContainText('Я устал.');
  await expect(page.locator('.game-toast')).toHaveCount(0);
  await expect(voice).toHaveAttribute('data-recovery-starts', '1');
  await expect.poll(voicePaused).toBe(false);

  const review = help.getByRole('button', { name: 'Повторить правило' });
  const before = await page.locator('.workshop > .sr-only').textContent();
  await review.click();
  const dialog = page.getByRole('dialog', { name: 'Дорожный журнал' });
  await expect(dialog).toBeVisible();
  const rule = dialog
    .locator('details[open]')
    .filter({ hasText: 'Вспомнить правило a/an' });
  await expect(rule).toContainText('Apple начинается с гласного');
  await expect(rule.getByText(/A и an — формы/)).toBeInViewport();
  await expect.poll(voicePaused).toBe(true);
  await dialog
    .getByRole('button', { name: 'Вернуться к полю', exact: true })
    .click();
  await expect(board).toBeFocused();
  await expect(phrase).toHaveText('an key');
  expect(await page.locator('.workshop > .sr-only').textContent()).toBe(before);

  for (const size of mobile
    ? [
        { width: 360, height: 800 },
        { width: 568, height: 320 },
        { width: 360, height: 322 },
      ]
    : [{ width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await expect(review).toBeInViewport({ ratio: 0.99 });
    await expect(phrase).toBeInViewport({ ratio: 0.99 });
    if (size.width > size.height && size.height <= 530) {
      const card = (await help.boundingBox())!;
      const space = (await page
        .locator('.landscape-board-space')
        .boundingBox())!;
      expect(card.y + card.height).toBeLessThanOrEqual(space.y);
    }
    await page.screenshot({
      path: info.outputPath(`recovery-${size.width}x${size.height}.png`),
    });
  }

  await help.getByRole('button', { name: 'Подсказка', exact: true }).click();
  await expect(help).toContainText(
    'Произнеси key. С какого звука начинается слово?',
  );
  await expect(phrase).toHaveText('an key');
  await help.getByRole('button', { name: 'Закрыть помощь Люми' }).click();
  await retry();
  await expect(help).toHaveCount(0);
  await expect(voice).toHaveAttribute('data-recovery-starts', '1');
  expect(errors).toEqual([]);
});
