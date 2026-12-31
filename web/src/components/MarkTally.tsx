const MARK_STROKES = [
  { x1: 1, y1: 17, x2: 7, y2: 1 }, // A: left side
  { x1: 7, y1: 1, x2: 13, y2: 17 }, // A: right side
  { x1: 4, y1: 11, x2: 10, y2: 11 }, // A: crossbar
  { x1: 18, y1: 1, x2: 18, y2: 17 }, // first L: upright
  { x1: 18, y1: 17, x2: 25, y2: 17 }, // first L: base
  { x1: 30, y1: 1, x2: 30, y2: 17 }, // second L: upright
  { x1: 30, y1: 17, x2: 37, y2: 17 }, // second L: base
] as const;

export function MarkTally({ marks, className }: { marks: number; className?: string }) {
  if (marks <= 0) return null;

  const groups = Math.ceil(marks / MARK_STROKES.length);
  const width = groups * 40;

  return (
    <svg
      className={['mark-tally', className].filter(Boolean).join(' ')}
      viewBox={`0 0 ${width} 18`}
      width={width}
      height="18"
      role="img"
      aria-label={`${marks} ${marks === 1 ? 'mark' : 'marks'}`}
    >
      {Array.from({ length: marks }, (_, index) => {
        const stroke = MARK_STROKES[index % MARK_STROKES.length];
        if (!stroke) return null;

        const offset = Math.floor(index / MARK_STROKES.length) * 40;
        return (
          <line
            key={index}
            x1={stroke.x1 + offset}
            y1={stroke.y1}
            x2={stroke.x2 + offset}
            y2={stroke.y2}
          />
        );
      })}
    </svg>
  );
}
