/**
 * A domino rendered with CSS pips (§ table UI). Each half is a 3×3 grid;
 * the pip pattern follows standard domino faces. Doubles get a distinct
 * frame so they read at a glance.
 */
import type { Tile } from '@forty-two/core';

const PIPS: readonly number[][] = [
  [], // 0
  [4], // 1
  [0, 8], // 2
  [0, 4, 8], // 3
  [0, 2, 6, 8], // 4
  [0, 2, 4, 6, 8], // 5
  [0, 2, 3, 5, 6, 8], // 6 — two vertical columns
];
const HORIZONTAL_SIX_PIPS = [0, 1, 2, 6, 7, 8];

function Half({ value, orientation }: { value: number; orientation: 'h' | 'v' }) {
  const cells = Array.from({ length: 9 }, (_, i) => i);
  const pips = value === 6 && orientation === 'h' ? HORIZONTAL_SIX_PIPS : (PIPS[value] ?? []);
  return (
    <span className="domino-half">
      {cells.map((i) => (
        <span key={i} className={pips.includes(i) ? 'pip on' : 'pip'} />
      ))}
    </span>
  );
}

export interface DominoProps {
  tile: Tile;
  size?: 'sm' | 'md' | 'lg';
  /** 'h' = halves side by side (horizontal), 'v' = stacked (vertical). */
  orientation?: 'h' | 'v';
  faceDown?: boolean;
  legal?: boolean;
  played?: boolean;
  onClick?: () => void;
  title?: string;
  /** Render the pip art as decoration inside another interactive control. */
  staticDisplay?: boolean;
}

export function Domino({
  tile,
  size = 'md',
  orientation = 'h',
  faceDown = false,
  legal = false,
  played = false,
  onClick,
  title,
  staticDisplay = false,
}: DominoProps) {
  const double = tile.a === tile.b;
  const cls = [
    'domino',
    `domino-${size}`,
    orientation === 'v' ? 'domino-v' : 'domino-h',
    double ? 'domino-double' : '',
    faceDown ? 'domino-facedown' : '',
    legal ? 'domino-legal' : '',
    played ? 'domino-played' : '',
    onClick ? 'domino-clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const face = faceDown ? (
    <span className="domino-back" />
  ) : (
    <>
      <Half value={tile.a} orientation={orientation} />
      <span className="domino-divider" />
      <Half value={tile.b} orientation={orientation} />
    </>
  );

  if (staticDisplay) {
    return (
      <span className={cls} aria-hidden="true">
        {face}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={!onClick}
      title={title ?? (faceDown ? 'face down' : `${tile.a}-${tile.b}`)}
      aria-label={faceDown ? 'face-down tile' : `domino ${tile.a}-${tile.b}`}
    >
      {face}
    </button>
  );
}
