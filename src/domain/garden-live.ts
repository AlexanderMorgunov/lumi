import type { LevelDefinition, Piece, Position } from './levels';

type Route = NonNullable<LevelDefinition['liveRoute']>;
type Board = Pick<
  LevelDefinition,
  | 'columns'
  | 'rows'
  | 'walls'
  | 'slots'
  | 'start'
  | 'pieces'
  | 'answers'
  | 'liveRoute'
  | 'openSceneryOnSuccess'
>;

const word = (text: string, x: number, y: number): Piece => ({
  id: text,
  kind: 'word',
  word: text,
  x,
  y,
});

export function gardenLiveBoard(kind: Route['kind']): Board {
  if (kind === 'waymark') {
    const left = { x: 1, y: 1 };
    const right = { x: 7, y: 1 };
    const go = { x: 3, y: 2 };
    const direction = { x: 4, y: 2 };
    return {
      columns: 9,
      rows: 6,
      walls: [0, 2, 3, 4, 5, 6, 8].flatMap((x) => [
        { x, y: 0 },
        { x, y: 1 },
      ]),
      slots: [go, direction],
      start: { x: 4, y: 4 },
      pieces: [word('Go', 3, 2), word('left', 4, 3), word('right', 6, 3)],
      answers: [],
      liveRoute: {
        kind,
        devices: [
          {
            label: 'Левая калитка',
            position: left,
            passage: left,
            feeds: [
              [
                { position: go, word: 'Go' },
                { position: direction, word: 'left' },
              ],
            ],
          },
          {
            label: 'Правая калитка',
            position: right,
            passage: right,
            feeds: [
              [
                { position: go, word: 'Go' },
                { position: direction, word: 'right' },
              ],
            ],
          },
        ],
        pickup: { x: 1, y: 0 },
        exit: { x: 7, y: 0 },
      },
    };
  }

  const slots = [
    {
      x: 3,
      y: 3,
      caption: { command: 'Open the gate', meaning: 'Открой калитку' },
    },
    {
      x: 4,
      y: 3,
      caption: { command: 'Open both', meaning: 'Открой оба' },
    },
    {
      x: 5,
      y: 3,
      caption: { command: 'Open the box', meaning: 'Открой ящик' },
    },
  ];
  const gate = { x: 7, y: 1 };
  const box = { x: 7, y: 0 };
  return {
    columns: 9,
    rows: 6,
    walls: [0, 1, 2, 3, 4, 5, 6, 8].flatMap((x) => [
      { x, y: 0 },
      { x, y: 1 },
    ]),
    slots,
    start: { x: 3, y: 5 },
    pieces: [word('Open', 3, 4)],
    answers: [],
    liveRoute: {
      kind,
      devices: [
        {
          label: 'Служебная калитка',
          position: gate,
          passage: gate,
          feeds: slots
            .slice(0, 2)
            .map((position) => [{ position, word: 'Open' }]),
        },
        {
          label: 'Ящик с отражателем',
          position: box,
          feeds: slots.slice(1).map((position) => [{ position, word: 'Open' }]),
        },
      ],
      exit: box,
    },
    openSceneryOnSuccess: true,
  };
}

export function deviceOpen(
  device: Route['devices'][number],
  pieces: readonly Piece[],
) {
  return device.feeds.some((feed) =>
    feed.every(({ position, word }) =>
      pieces.some(
        (piece) =>
          piece.kind === 'word' &&
          piece.word === word &&
          sameCell(piece, position),
      ),
    ),
  );
}

function sameCell(a: Position, b: Position) {
  return a.x === b.x && a.y === b.y;
}

export function signalPathOpen(
  level: LevelDefinition,
  pieces: readonly Piece[],
) {
  const route = level.liveRoute;
  return (
    route?.kind === 'shared-open' &&
    route.devices.every((device) => deviceOpen(device, pieces))
  );
}

export function liveRouteStatus(
  level: LevelDefinition,
  pieces: readonly Piece[],
  carrying: boolean,
) {
  const route = level.liveRoute;
  if (!route) return '';
  return [
    ...route.devices.map(
      (device) =>
        `${device.label} ${deviceOpen(device, pieces) ? 'открыт' : 'закрыт'}${device.passage ? 'а' : ''}`,
    ),
    ...(route.pickup
      ? [carrying ? 'Фонарь у Люми' : 'Фонарь за левой калиткой']
      : []),
  ].join(' · ');
}
