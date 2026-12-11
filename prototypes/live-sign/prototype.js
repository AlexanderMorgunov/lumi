const byId = (id) => document.getElementById(id);
const junction = byId('junction');
const scene = byId('scene');
const board = byId('board');
const grab = byId('grab');
const undoButton = byId('undo');
const menu = byId('menu');
const journal = byId('journal');
const directions = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const keys = {
  ArrowUp: 'up',
  ArrowLeft: 'left',
  ArrowDown: 'down',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
};
const poses = { down: 0, left: 1, right: 2, up: 3 };
const gates = { left: [1, 2], right: [7, 2] };
const lampCell = [1, 1];
const exitCell = [7, 1];
const goCell = [4, 3];
const signSlot = [5, 3];
const width = 9;
const height = 6;
const startingState = {
  hero: [5, 5],
  facing: 'up',
  words: { left: [5, 4], right: [6, 3] },
  lamp: false,
  done: false,
};
const initialFeedback = 'Подвинь табличку в рамку рядом с Go.';
let state = startingState;
let feedback = initialFeedback;
let history = [];
let held = null;
let choosing = false;

const same = ([x, y], [u, v]) => x === u && y === v;
const step = ([x, y], [dx, dy]) => [x + dx, y + dy];
const wordAt = (cell, room = state) =>
  Object.keys(room.words).find((id) => same(room.words[id], cell));
const readSign = (room = state) => wordAt(signSlot, room);
const gateAt = (cell) => Object.keys(gates).find((id) => same(gates[id], cell));
const solid = ([x, y]) =>
  (y <= 1 && x === 4) || (y === 2 && x !== 1 && x !== 7);
const modalOpen = () => menu.open || journal.open;
const focusField = () => scene.focus({ preventScroll: true });

const cells = Array.from({ length: width * height }, (_, index) => {
  const cell = [index % width, Math.floor(index / width)];
  const node = document.createElement('span');
  const gate = gateAt(cell);
  const route =
    cell[1] <= 3 && (cell[0] === 1 ? 'left' : cell[0] === 7 ? 'right' : null);
  node.className = solid(cell)
    ? 'cell wall'
    : gate
      ? 'cell gate'
      : route
        ? 'cell route'
        : 'cell';
  if (gate) node.dataset.gate = gate;
  byId('cells').append(node);
  return { cell, node, gate, route };
});
const directionButtons = [...document.querySelectorAll('[data-direction]')];

function blockReason(cell) {
  const [x, y] = cell;
  if (x < 0 || y < 0 || x >= width || y >= height || solid(cell))
    return 'Дальше стена.';
  if (same(cell, goCell)) return 'Go закреплено на указателе.';
  const gate = gateAt(cell);
  return gate && readSign() !== gate
    ? 'Калитка закрыта. Поверни указатель.'
    : '';
}

function adjacent(direction) {
  return wordAt(step(state.hero, directions[direction]));
}

function heldStep(direction) {
  const offset = directions[direction];
  const hero = step(state.hero, offset);
  const word = step(state.words[held], offset);
  const blocked = [hero, word]
    .map((cell) => {
      const occupant = wordAt(cell);
      return (
        blockReason(cell) ||
        (occupant && occupant !== held ? 'Путь занят.' : '')
      );
    })
    .find(Boolean);
  return { hero, word, blocked };
}

function place(node, [x, y]) {
  node.style.setProperty('--x', x);
  node.style.setProperty('--y', y);
  node.dataset.cell = `${x},${y}`;
}

function render() {
  const active = readSign();
  const options = new Map();
  if (held)
    for (const direction of Object.keys(directions)) {
      const target = heldStep(direction);
      if (!target.blocked) options.set(direction, target.word);
    }
  const candidates = choosing ? Object.keys(directions).map(adjacent) : [];
  board.dataset.sign = active ?? 'none';
  board.dataset.lamp = String(state.lamp);
  for (const { cell, node, route, gate } of cells) {
    if (gate) node.dataset.open = String(active === gate);
    if (route) node.dataset.lit = String(active === route);
    node.dataset.target = String(
      [...options.values()].some((p) => same(cell, p)),
    );
  }
  for (const [id, cell] of Object.entries(state.words)) {
    const node = byId(id);
    place(node, cell);
    node.dataset.held = String(held === id);
    node.dataset.candidate = String(candidates.includes(id));
  }
  const hero = byId('hero');
  hero.style.setProperty('--pose', poses[state.facing]);
  hero.dataset.holding = String(Boolean(held));
  place(hero, state.hero);
  byId('lamp').hidden = state.lamp;
  byId('exit').dataset.active = String(state.lamp && active === 'right');
  byId('sign').textContent = active ? `Go ${active}.` : 'Go …';
  byId('sign-arrow').textContent =
    active === 'left' ? '←' : active === 'right' ? '→' : '·';
  byId('objective').textContent = state.done
    ? 'Люми прошёл развилку с фонарём.'
    : state.lamp
      ? 'Фонарь у Люми. Пройди к выходу справа.'
      : 'Забери фонарь слева и пройди к выходу справа.';
  byId('feedback').textContent = feedback;
  byId('positions').textContent = [
    ['Люми', state.hero],
    ...Object.entries(state.words),
  ]
    .map(([name, [x, y]]) => `${name}, столбец ${x + 1}, ряд ${y + 1}`)
    .join('. ');
  grab.setAttribute('aria-pressed', String(Boolean(held || choosing)));
  grab.disabled = state.done;
  undoButton.disabled = history.length === 0;
  for (const button of directionButtons) {
    const direction = button.dataset.direction;
    button.disabled = state.done;
    button.dataset.available = String(
      options.has(direction) || (choosing && Boolean(adjacent(direction))),
    );
  }
}

function commit(next) {
  const previousSign = readSign();
  const active = readSign(next);
  const pickedUp = !state.lamp && same(next.hero, lampCell);
  const lamp = state.lamp || pickedUp;
  const atExit = same(next.hero, exitCell);
  history.push(state);
  state = { ...next, lamp, done: lamp && atExit };
  if (state.done) feedback = 'Фонарь на месте. Выход найден.';
  else if (atExit) feedback = 'Это выход. Фонарь остался за левой калиткой.';
  else if (pickedUp)
    feedback = 'Люми забрал фонарь. Теперь направь указатель вправо.';
  else if (active !== previousSign) {
    feedback =
      active === 'left'
        ? 'Открылась левая калитка.'
        : active === 'right'
          ? 'Открылась правая калитка.'
          : 'Рамка пуста. Обе калитки закрылись.';
  } else if (held) feedback = 'Люми держит табличку.';
  else feedback = active ? 'Следуй за светом.' : initialFeedback;
  render();
}

function take(word, direction) {
  held = word;
  choosing = false;
  state = { ...state, facing: direction };
  feedback = 'Люми держит табличку.';
  render();
}

function release() {
  held = null;
  choosing = false;
  feedback = 'Люми отпустил табличку.';
  render();
}

function toggleGrab() {
  if (state.done) return;
  if (held || choosing) {
    release();
    return;
  }
  const front = adjacent(state.facing);
  if (front) {
    take(front, state.facing);
    return;
  }
  const nearby = Object.keys(directions).filter(adjacent);
  if (nearby.length === 1) {
    take(adjacent(nearby[0]), nearby[0]);
    return;
  }
  choosing = nearby.length > 1;
  feedback = choosing
    ? 'Выбери табличку стрелкой.'
    : 'Подойди к соседней табличке.';
  render();
}

function move(direction) {
  if (state.done || modalOpen()) return;
  if (choosing) {
    const word = adjacent(direction);
    if (word) take(word, direction);
    return;
  }
  if (held) {
    const target = heldStep(direction);
    if (target.blocked) {
      feedback = target.blocked;
      render();
    } else {
      commit({
        ...state,
        hero: target.hero,
        words: { ...state.words, [held]: target.word },
      });
    }
    return;
  }
  const offset = directions[direction];
  const destination = step(state.hero, offset);
  const words = { ...state.words };
  let cursor = destination;
  let blocked = blockReason(cursor);
  while (!blocked) {
    const word = wordAt(cursor);
    if (!word) break;
    cursor = step(cursor, offset);
    words[word] = cursor;
    blocked = blockReason(cursor);
  }
  if (blocked) {
    state = { ...state, facing: direction };
    feedback = blocked;
    render();
  } else commit({ ...state, hero: destination, facing: direction, words });
}

function undo() {
  if (!history.length) return;
  state = history.pop();
  held = null;
  choosing = false;
  feedback = 'Ход отменён.';
  render();
}

for (const button of directionButtons)
  button.addEventListener('click', () => {
    move(button.dataset.direction);
    focusField();
  });
grab.addEventListener('click', () => {
  toggleGrab();
  focusField();
});
undoButton.addEventListener('click', () => {
  undo();
  focusField();
});
byId('journal-button').addEventListener('click', () => journal.showModal());
byId('menu-button').addEventListener('click', () => menu.showModal());
for (const dialog of [menu, journal])
  dialog.addEventListener('close', focusField);
byId('restart').addEventListener('click', () => {
  state = startingState;
  feedback = initialFeedback;
  history = [];
  held = null;
  choosing = false;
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
  if (direction) move(direction);
  else if (event.code === 'KeyE') toggleGrab();
  else if (event.code === 'KeyZ' || event.code === 'Backspace') undo();
  else if (held || choosing) release();
  else menu.showModal();
});

let gesture = null;
scene.addEventListener('pointerdown', (event) => {
  focusField();
  if (!event.isPrimary || event.button !== 0) return;
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
  scene.setPointerCapture(event.pointerId);
});
scene.addEventListener('pointercancel', () => {
  gesture = null;
});
scene.addEventListener('lostpointercapture', () => {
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
  move(x > y ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
});

place(byId('go'), goCell);
place(byId('sign-frame'), goCell);
place(byId('sign-slot'), signSlot);
place(byId('lamp'), lampCell);
place(byId('exit'), exitCell);
render();
focusField();
