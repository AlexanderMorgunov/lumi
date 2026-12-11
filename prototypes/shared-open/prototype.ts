import type { LevelDefinition } from '../../src/domain/levels';
import {
  createPuzzle,
  grabTargets,
  offsets,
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

const readers = {
  gate: { x: 2, y: 3 },
  shared: { x: 3, y: 3 },
  chest: { x: 4, y: 3 },
} as const;
type Reader = keyof typeof readers;
type Routing = Reader | 'off';
const gate = { x: 5, y: 2 };
const chest = { x: 5, y: 1 };
const wallRow = [0, 1, 2, 3, 4, 6].map((x) => ({ x, y: 2 }));

function layout(...locked: Position[]): LevelDefinition {
  return {
    id: 'shared-open-demo',
    revision: 1,
    columns: 7,
    rows: 6,
    start: { x: 2, y: 5 },
    walls: [...wallRow, ...locked],
    slots: [readers.shared],
    pieces: [{ id: 'open', word: 'Open', kind: 'word', x: 2, y: 4 }],
    answers: [{ words: ['Open'], goal: true }],
    mistakes: [],
  };
}
const routedLayouts: Record<Routing, LevelDefinition> = {
  off: layout(gate, chest),
  gate: layout(chest),
  shared: layout(),
  chest: layout(gate),
};
const level = routedLayouts.off;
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
const initialFeedback = 'Подвинь Open в один из пазов.';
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

function routingFor(state: PuzzleState): Routing {
  const word = state.pieces[0]!;
  return (
    (Object.keys(readers) as Reader[]).find((id) =>
      samePosition(word, readers[id]),
    ) ?? 'off'
  );
}

function place(node: HTMLElement, { x, y }: Position) {
  node.style.setProperty('--x', String(x));
  node.style.setProperty('--y', String(y));
  node.dataset.cell = `${x},${y}`;
}

function render() {
  const routing = routingFor(room);
  const gateOpen = routing === 'gate' || routing === 'shared';
  const chestOpen = routing === 'chest' || routing === 'shared';
  const targets = grabTargets(room);
  board.dataset.routing = routing;
  for (const { position, node } of cells) {
    if (samePosition(position, gate)) node.dataset.open = String(gateOpen);
    if (position.x === gate.x && position.y !== gate.y && position.y <= 3)
      node.dataset.lit = String(gateOpen);
    node.dataset.target = String(
      targets.some((target) => samePosition(target.position, position)),
    );
  }
  byId('gate-slot').dataset.active = String(routing === 'gate');
  byId('shared-slot').dataset.active = String(routing === 'shared');
  byId('chest-slot').dataset.active = String(routing === 'chest');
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
  byId('gate-command').dataset.active = String(gateOpen);
  byId('chest-command').dataset.active = String(chestOpen);
  byId('gate-verb').textContent = gateOpen ? 'Open' : '…';
  byId('chest-verb').textContent = chestOpen ? 'Open' : '…';
  byId('gate-status').textContent = gateOpen
    ? 'Калитка открыта'
    : 'Калитка закрыта';
  byId('chest-status').textContent = chestOpen
    ? 'Сундук открыт'
    : 'Сундук закрыт';
  byId('chest').dataset.open = String(chestOpen);
  byId('chest').dataset.empty = String(room.completed);
  byId('objective').textContent = room.completed
    ? 'Ключ у Люми.'
    : 'Забери ключ из сундука за калиткой.';
  byId('feedback').textContent = feedback;
  byId('positions').textContent =
    `Люми, столбец ${room.x + 1}, ряд ${room.y + 1}. ` +
    room.pieces
      .map(({ id, x, y }) => `${id}, столбец ${x + 1}, ряд ${y + 1}`)
      .join('. ');
}

function play(action: PuzzleAction) {
  if (modalOpen()) return;
  const before = routingFor(room);
  const next = reducePuzzle(room, action);
  const after = routingFor(next);
  const chestOpen = after === 'shared' || after === 'chest';
  room = {
    ...next,
    definition: routedLayouts[after],
    completed: chestOpen && samePosition(next, chest),
  };
  if (room.completed) feedback = 'Люми забрал ключ.';
  else if (action.type === 'undo') feedback = 'Ход отменён.';
  else if (before !== after) {
    feedback =
      after === 'shared'
        ? 'Обе команды действуют. Проход к ключу свободен.'
        : after === 'gate'
          ? 'Проход открыт. Сундуку нужна своя команда.'
          : after === 'chest'
            ? 'Ключ виден. Осталось открыть калитку.'
            : 'Пазы пусты. Оба устройства закрылись.';
  } else if (action.type === 'move' && room.feedback === 'blocked') {
    const delta = offsets[action.direction];
    const target = { x: room.x + delta.x, y: room.y + delta.y };
    feedback = samePosition(target, gate)
      ? 'Калитка закрыта.'
      : samePosition(target, chest)
        ? 'Сундук закрыт. Ключ пока не достать.'
        : 'Дальше стена.';
  } else {
    feedback =
      movementFeedback[room.feedback] ??
      (after === 'shared' ? 'Пройди через калитку к сундуку.' : feedback);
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

for (const [id, position] of Object.entries(readers))
  place(byId(`${id}-slot`), position);
place(byId('chest'), chest);
render();
focusField();
