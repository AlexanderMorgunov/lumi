import { expect, test } from '@playwright/test';
import { field, finishTalk } from './helpers/workshop';

test('grabs and moves a word with the keyboard or touch', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Карта фонарей/ }).click();
  await page.getByRole('button', { name: /^Эпизод 5:/ }).click();
  await page
    .getByRole('button', { name: 'DEV · Открыть просьбу о ключе' })
    .click();
  await finishTalk(page, 'Начать просьбу');

  const board = field(page);
  const grip = page.getByRole('button', {
    name: 'Захватить или отпустить табличку',
  });
  const labels = { Up: 'Вверх', Down: 'Вниз', Left: 'Влево', Right: 'Вправо' };
  type Step = keyof typeof labels;
  const arrow = (step: Step) =>
    page.getByRole('button', { name: labels[step], exact: true });
  const move = async (step: Step) => {
    if (mobile) await arrow(step).tap();
    else await page.keyboard.press('Arrow' + step);
  };
  const toggle = async () => {
    if (mobile) await grip.tap();
    else await page.keyboard.press('KeyE');
  };
  const directions = async (...allowed: Step[]) => {
    for (const step of Object.keys(labels) as Step[])
      await expect(arrow(step)).toHaveAttribute(
        'data-grab-direction',
        String(allowed.includes(step)),
      );
  };
  const capture = async (name: string) => {
    await expect(board).toHaveAttribute('data-lumi-mood', 'grab');
    await page.screenshot({ path: info.outputPath(name + '.png') });
  };

  await board.focus();
  for (const key of [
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
    await page.keyboard.press('Arrow' + key);
  const phrase = page.getByLabel('Слова в рамке чтения');
  await expect(phrase).toHaveText('an key');
  await toggle();
  await expect(grip).toHaveAttribute('aria-pressed', 'true');
  await directions('Down', 'Left');
  await move('Right');
  const notice = page.locator('.grab-toast');
  await expect(notice).toContainText('Путь занят');
  await expect(notice).toBeInViewport({ ratio: 0.99 });
  await expect(phrase).toHaveText('an key');

  if (mobile) {
    for (const size of [
      { width: 360, height: 800 },
      { width: 568, height: 320 },
      { width: 360, height: 322 },
    ]) {
      await page.setViewportSize(size);
      const grabBox = (await grip.boundingBox())!;
      const rightBox = (await arrow('Right').boundingBox())!;
      expect(grabBox.x).toBeGreaterThanOrEqual(rightBox.x + rightBox.width - 1);
      expect(Math.abs(grabBox.y - rightBox.y)).toBeLessThan(2);
      expect(grabBox.width).toBeGreaterThanOrEqual(44);
      await expect(grip).toBeInViewport({ ratio: 0.99 });
      await expect(notice).toBeInViewport({ ratio: 0.99 });
      await expect(
        page.getByRole('button', { name: 'Отмена', exact: true }),
      ).toBeInViewport();
      await expect(phrase).toBeInViewport();
      await capture(`at-wall-${size.width}x${size.height}`);
    }
    await page.setViewportSize({ width: 568, height: 320 });
  } else await capture('at-wall');

  await move('Left');
  await expect(phrase).toHaveText('… key');
  await move('Right');
  await expect(phrase).toHaveText('an key');
  await move('Down');
  await move('Down');
  await directions('Up', 'Left', 'Right');
  await page.getByRole('button', { name: 'Меню и пауза' }).click();
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click();
  await expect(grip).toHaveAttribute('aria-pressed', 'true');
  await move('Up');
  await page.keyboard.press('KeyZ');
  await expect(grip).toHaveAttribute('aria-pressed', 'false');
  await expect(board).not.toHaveAttribute('data-lumi-mood', 'grab');

  await move('Left');
  await move('Up');
  await toggle();
  await capture('right-facing');
  await toggle();
  await move('Up');
  await move('Right');
  await toggle();
  await capture('down-facing');
  await toggle();
  await move('Right');
  await move('Down');
  await toggle();
  await capture('left-facing');
  await page.keyboard.press('Escape');
  await expect(grip).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});
