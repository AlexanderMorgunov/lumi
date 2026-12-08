import type { LevelDefinition } from '../../src/domain/levels';
import {
  createPuzzle,
  grabTargets,
  readPhrase,
  reducePuzzle,
  samePosition,
  type Direction,
  type Position,
  type PuzzleAction,
} from '../../src/domain/puzzle';

function byId<T extends HTMLElement = HTMLElement>(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

const level: LevelDefinition = {
  id: 'packing-demo',
  revision: 1,
  columns: 7,
  rows: 4,
  start: { x: 3, y: 3 },
  walls: [],
  slots: [{ x: 3, y: 1 }],
  pieces: [
    { id: 'on', word: 'on', kind: 'word', x: 3, y: 2 },
    { id: 'in', word: 'in', kind: 'word', x: 4, y: 1 },
  ],
  answers: [
    { words: ['in'], goal: true },
    { words: ['on'], goal: false },
  ],
  mistakes: [],
};
const keys: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowLeft: 'left',
  ArrowDown: 'down',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
};
const poses: Record<Direction, number> = { down: 0, left: 1, right: 2, up: 3 };
const movementFeedback = {
  blocked: 'Дальше край поля.',
  'grab-hold': 'Люми держит табличку.',
  'grab-choose': 'Выбери табличку стрелкой.',
  'grab-release': 'Люми отпустил табличку.',
  'grab-missing': 'Подойди к табличке на соседнюю клетку.',
  'grab-wall': 'Табличка упёрлась в край поля.',
  'grab-obstacle': 'Путь занят.',
  undo: 'Ход отменён.',
};
const initialFeedback = 'Передвинь предлог в рамку.';
const junction = byId('junction');
const scene = byId('scene');
const board = byId('board');
const menu = byId<HTMLDialogElement>('menu');
const journal = byId<HTMLDialogElement>('journal');
const directions = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-direction]'),
];
const grab = byId<HTMLButtonElement>('grab');
const send = byId<HTMLButtonElement>('send');
const undo = byId<HTMLButtonElement>('undo');
const hero = byId('hero');
const cells = Array.from({ length: level.columns * level.rows }, (_, index) => {
  const position = {
    x: index % level.columns,
    y: Math.floor(index / level.columns),
  };
  const node = document.createElement('span');
  node.className = 'cell';
  byId('cells').append(node);
  return { position, node };
});
let room = createPuzzle('cat', level);
let feedback = initialFeedback;

const modalOpen = () => menu.open || journal.open;
const focusField = () => scene.focus({ preventScroll: true });

function selectedWord() {
  const [word] = readPhrase(room);
  return word === 'in' || word === 'on' ? word : '';
}

function place(node: HTMLElement, { x, y }: Position) {
  node.style.setProperty('--x', String(x));
  node.style.setProperty('--y', String(y));
  node.dataset.cell = `${x},${y}`;
}

function render() {
  const word = selectedWord();
  const targets = grabTargets(room);
  board.dataset.command = word;
  for (const { position, node } of cells)
    node.dataset.target = String(
      targets.some((target) => samePosition(target.position, position)),
    );
  for (const piece of room.pieces) {
    const node = byId(piece.id);
    place(node, piece);
    node.dataset.held = String(
      Boolean(
        room.grab && room.grab !== 'choose' && room.grab.wordId === piece.id,
      ),
    );
    node.dataset.candidate = String(
      room.grab === 'choose' &&
        targets.some((target) => samePosition(target.position, piece)),
    );
  }
  hero.style.setProperty('--pose', String(poses[room.facing]));
  hero.dataset.holding = String(Boolean(room.grab && room.grab !== 'choose'));
  place(hero, room);
  grab.setAttribute('aria-pressed', String(Boolean(room.grab)));
  grab.disabled = room.completed;
  undo.disabled = !room.history.length;
  send.disabled = room.completed;
  for (const button of directions) {
    button.disabled = room.completed;
    button.dataset.available = String(
      targets.some((target) => target.direction === button.dataset.direction),
    );
  }
  byId('preposition').textContent = word || '…';
  byId('crate').dataset.placement = word || 'tray';
  byId('crate').dataset.sent = String(room.completed);
  byId('placement-label').textContent = room.completed
    ? 'Ящик отправлен'
    : word === 'in'
      ? 'Ключ внутри ящика'
      : word === 'on'
        ? 'Ключ на крышке'
        : 'Ключ на подставке';
  byId('objective').textContent = room.completed
    ? 'Ключ отправлен в ящике.'
    : 'Уложи ключ в ящик для отправки.';
  byId('feedback').textContent = feedback;
  byId('positions').textContent =
    `Люми, столбец ${room.x + 1}, ряд ${room.y + 1}. ` +
    room.pieces
      .map(({ id, x, y }) => `${id}, столбец ${x + 1}, ряд ${y + 1}`)
      .join('. ');
}

function play(action: PuzzleAction) {
  if (modalOpen()) return;
  const before = selectedWord();
  if (action.type === 'apply' && before !== 'in') {
    feedback =
      before === 'on'
        ? 'Ключ на крышке. Для отправки положи его внутрь.'
        : 'Механизм ждёт предлог в рамке.';
    render();
    return;
  }
  room = reducePuzzle(room, action);
  const after = selectedWord();
  if (room.completed) feedback = 'Ключ уехал вместе с ящиком.';
  else if (action.type === 'undo') feedback = movementFeedback.undo;
  else if (before !== after) {
    feedback =
      after === 'in'
        ? 'Теперь ящик можно отправить.'
        : after === 'on'
          ? 'Ключ на крышке. Для отправки убери его внутрь.'
          : 'Ключ вернулся на подставку.';
  } else {
    feedback =
      movementFeedback[room.feedback as keyof typeof movementFeedback] ??
      (after ? 'Можно изменить команду или отправить ящик.' : initialFeedback);
  }
  render();
}

function bind(button: HTMLButtonElement, action: PuzzleAction) {
  button.addEventListener('click', () => {
    play(action);
    focusField();
  });
}
for (const button of directions)
  bind(button, {
    type: 'move',
    direction: button.dataset.direction as Direction,
  });
bind(grab, { type: 'grab' });
bind(undo, { type: 'undo' });
bind(send, { type: 'apply' });
byId('journal-button').addEventListener('click', () => journal.showModal());
byId('menu-button').addEventListener('click', () => menu.showModal());
for (const dialog of [menu, journal])
  dialog.addEventListener('close', focusField);
byId('restart').addEventListener('click', () => {
  room = createPuzzle('cat', level);
  feedback = initialFeedback;
  menu.close();
  render();
});

junction.addEventListener('keydown', (event) => {
  if (modalOpen() || event.altKey || event.ctrlKey || event.metaKey) return;
  const direction = keys[event.code];
  const submit = event.code === 'Enter' && event.target === scene;
  if (
    !direction &&
    !submit &&
    !['KeyE', 'KeyZ', 'Backspace', 'Escape'].includes(event.code)
  )
    return;
  event.preventDefault();
  if (event.repeat) return;
  if (direction) play({ type: 'move', direction });
  else if (submit) play({ type: 'apply' });
  else if (event.code === 'KeyE') play({ type: 'grab' });
  else if (event.code === 'KeyZ' || event.code === 'Backspace')
    play({ type: 'undo' });
  else if (room.grab) play({ type: 'grab' });
  else menu.showModal();
});

let gesture: { id: number; x: number; y: number } | null = null;
scene.addEventListener('pointerdown', (event) => {
  focusField();
  if (!event.isPrimary || event.button !== 0) return;
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
  scene.setPointerCapture(event.pointerId);
});
for (const name of ['pointercancel', 'lostpointercapture'])
  scene.addEventListener(name, () => {
    gesture = null;
  });
scene.addEventListener('pointerup', (event) => {
  const start = gesture;
  gesture = null;
  if (!start || start.id !== event.pointerId) return;
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (Math.max(x, y) < 26 || Math.max(x, y) < Math.min(x, y) * 1.3) return;
  play({
    type: 'move',
    direction: x > y ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up',
  });
});

place(byId('slot'), level.slots[0]!);
render();
focusField();
