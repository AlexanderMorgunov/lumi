import type { PuzzleAction } from '../../src/domain/puzzle';

const moves = (
  ...directions: ('up' | 'down' | 'left' | 'right')[]
): PuzzleAction[] =>
  directions.map((direction) => ({ type: 'move', direction }));

export const waymarkPickup = moves(
  'up',
  'left',
  'left',
  'left',
  'up',
  'up',
  'up',
);
export const waymarkReturn = moves(
  'down',
  'down',
  'down',
  'right',
  'right',
  'right',
);
export const waymarkRoute = [
  ...waymarkPickup,
  ...waymarkReturn,
  { type: 'grab' } as const,
  ...moves('down'),
  { type: 'grab' } as const,
  ...moves(
    'right',
    'right',
    'up',
    'right',
    'up',
    'left',
    'left',
    'down',
    'right',
    'right',
    'up',
    'up',
    'up',
  ),
];
export const sharedRoute = moves(
  'up',
  'left',
  'up',
  'right',
  'up',
  'right',
  'right',
  'right',
  'right',
  'up',
  'up',
);
