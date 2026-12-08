import type { LevelDefinition } from '../../src/domain/levels';
import {
  createPuzzle,
  grabTargets,
  offsets,
  readPhrase,
  reducePuzzle,
  samePosition,
  type Direction,
  type Feedback,
  type Position,
  type PuzzleAction,
  type PuzzleState,
} from '../../src/domain/puzzle';

function byId<T extends HTMLElement = HTMLElement>(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

const gate = { x: 5, y: 2 };
const bag = { x: 5, y: 1 };
const lamp = { x: 1, y: 1 };
const plate = { x: 1, y: 4 };
const slot = { x: 3, y: 3 };
const wallRow = [0, 1, 2, 3, 4, 6].map((x) => ({ x, y: 2 }));

function layout(...locked: Position[]): LevelDefinition {
  return {
    id: 'conditional-gate-demo',
    revision: 1,
    columns: 7,
    rows: 6,
    start: { x: 3, y: 5 },
    walls: [...wallRow, ...locked],
    slots: [slot],
    pieces: [
      { id: 'on', word: 'on', kind: 'word', x: 3, y: 4 },
      { id: 'off', word: 'off', kind: 'word', x: 4, y: 3 },
    ],
    answers: [
      { words: ['on'], goal: true },
      { words: ['off'], goal: true },
    ],
    mistakes: [],
  };
}
const level = layout(gate);
const openLayout = layout();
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
const movementFeedback: Partial<Record<Feedback, string>> = {
  'grab-hold': 'Люми держит табличку.',
  'grab-choose': 'Выбери табличку стрелкой.',
  'grab-release': 'Люми отпустил табличку.',
  'grab-missing': 'Подойди к табличке на соседнюю клетку.',
  'grab-wall': 'Табличка упёрлась в препятствие.',
  'grab-obstacle': 'Путь занят.',
};
const initialFeedback = 'Поставь on или off в рамку.';
const waitingFeedback = 'Калитка ждёт. Наступи на плиту, чтобы зажечь фонарь.';
const openedFeedback = 'Условие выполнено. Калитка открылась.';
const junction = byId('junction');
const scene = byId('scene');
const board = byId('board');
const menu = byId<HTMLDialogElement>('menu');
const journal = byId<HTMLDialogElement>('journal');
const directions = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-direction]'),
];
const grab = byId<HTMLButtonElement>('grab');
const undo = byId<HTMLButtonElement>('undo');
const hero = byId('hero');
const cells = Array.from({ length: level.columns * level.rows }, (_, index) => {
  const position = {
    x: index % level.columns,
    y: Math.floor(index / level.columns),
  };
  const node = document.createElement('span');
  node.className = samePosition(position, gate)
    ? 'cell gate'
    : wallRow.some((wall) => samePosition(position, wall))
      ? 'cell wall'
      : 'cell';
  byId('cells').append(node);
  return { position, node };
});
let room = createPuzzle('cat', level);
let feedback = initialFeedback;

const modalOpen = () => menu.open || journal.open;
const focusField = () => scene.focus({ preventScroll: true });

function conditionAt(state: PuzzleState) {
  return readPhrase(state)[0] ?? '';
}

function place(node: HTMLElement, { x, y }: Position) {
  node.style.setProperty('--x', String(x));
  node.style.setProperty('--y', String(y));
  node.dataset.cell = `${x},${y}`;
}

function render() {
  const condition = conditionAt(room);
  const lampOn = samePosition(room, plate);
  const gateOpen = room.definition === openLayout;
  const targets = grabTargets(room);
  board.dataset.lamp = lampOn ? 'on' : 'off';
  board.dataset.condition = condition;
  for (const { position, node } of cells) {
    if (samePosition(position, gate)) node.dataset.open = String(gateOpen);
    node.dataset.target = String(
      targets.some((target) => samePosition(target.position, position)),
    );
  }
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
  for (const button of directions) {
    button.disabled = room.completed;
    button.dataset.available = String(
      targets.some((target) => target.direction === button.dataset.direction),
    );
  }
  byId('gate-command').dataset.open = String(gateOpen);
  byId('condition').textContent = condition || '…';
  byId('lamp-status').textContent = lampOn ? 'Фонарь горит' : 'Фонарь погашен';
  byId('gate-status').textContent = gateOpen
    ? 'Калитка открыта'
    : 'Калитка закрыта';
  byId('bag').hidden = room.completed;
  byId('objective').textContent = room.completed
    ? 'Сумка у Люми.'
    : 'Забери сумку.';
  byId('feedback').textContent = feedback;
  byId('positions').textContent =
    `Люми, столбец ${room.x + 1}, ряд ${room.y + 1}. ` +
    'Рамка в столбце 4, ряду 4. Плита в столбце 2, ряду 5. ' +
    'Калитка в столбце 6, ряду 3. Сумка в столбце 6, ряду 2. ' +
    room.pieces
      .map(({ id, x, y }) => `${id}, столбец ${x + 1}, ряд ${y + 1}`)
      .join('. ');
}

function play(action: PuzzleAction) {
  if (modalOpen()) return;
  const previous = room;
  const next = reducePuzzle(room, action);
  if (next === previous) return;
  const condition = conditionAt(next);
  const lampOn = samePosition(next, plate);
  const gateOpen =
    next.definition === openLayout ||
    (action.type === 'move' &&
      next.moves > previous.moves &&
      condition === (lampOn ? 'on' : 'off'));
  room = {
    ...next,
    definition: gateOpen ? openLayout : level,
    completed: gateOpen && samePosition(next, bag),
  };
  if (room.completed) feedback = 'Люми забрал сумку.';
  else if (action.type === 'undo') {
    feedback = gateOpen
      ? 'Ход отменён. Калитка открыта.'
      : condition
        ? 'Ход отменён. Калитка ждёт.'
        : 'Ход отменён. Рамка пуста.';
  } else if (gateOpen && previous.definition === level) {
    feedback = openedFeedback;
  } else if (lampOn !== samePosition(previous, plate)) {
    feedback = lampOn
      ? 'Фонарь загорелся.'
      : gateOpen
        ? 'Фонарь погас. Калитка осталась открытой.'
        : 'Фонарь погас.';
  } else if (action.type === 'move' && room.feedback === 'blocked') {
    const delta = offsets[action.direction];
    const target = { x: room.x + delta.x, y: room.y + delta.y };
    feedback = samePosition(target, gate)
      ? condition
        ? waitingFeedback
        : 'Калитка закрыта. Заполни рамку.'
      : 'Путь занят.';
  } else {
    feedback =
      movementFeedback[room.feedback] ??
      (gateOpen
        ? 'Пройди через калитку к сумке.'
        : condition
          ? waitingFeedback
          : initialFeedback);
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
  if (
    !direction &&
    !['KeyE', 'KeyZ', 'Backspace', 'Escape'].includes(event.code)
  )
    return;
  event.preventDefault();
  if (event.repeat) return;
  if (direction) play({ type: 'move', direction });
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

place(byId('condition-slot'), slot);
place(byId('plate'), plate);
place(byId('lamp'), lamp);
place(byId('bag'), bag);
render();
focusField();
