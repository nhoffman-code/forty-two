/**
 * Table UI render tests (§ table UI, § flow UIs): the dominoes, trick area,
 * hand, won-trick pile, and the bidding / trump / Nello panels render the
 * expected markup from a view.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Domino } from '../src/components/Domino.js';
import { ScoreBoard } from '../src/components/ScoreBoard.js';
import { MarkTally } from '../src/components/MarkTally.js';
import { TrickArea } from '../src/components/TrickArea.js';
import { Hand } from '../src/components/Hand.js';
import { TrickPile } from '../src/components/TrickPile.js';
import { BidPanel } from '../src/components/BidPanel.js';
import { TrumpPicker } from '../src/components/TrumpPicker.js';
import { NelloPanel } from '../src/components/NelloPanel.js';
import { mockView } from './mockView.js';

function pipPattern(html: string, halfIndex: number): boolean[] {
  const half =
    [
      ...html.matchAll(
        /<span class="domino-half">((?:<span class="pip(?: on)?"><\/span>){9})<\/span>/g,
      ),
    ][halfIndex]?.[1] ?? '';
  return [...half.matchAll(/<span class="(pip(?: on)?)"><\/span>/g)].map(
    ([, className]) => className === 'pip on',
  );
}

describe('Domino', () => {
  it('renders both halves with the right pip counts', () => {
    const html = renderToStaticMarkup(<Domino tile={{ a: 6, b: 3 }} />);
    // 6 pips on the high half, 3 on the low half.
    const on = (html.match(/pip on/g) ?? []).length;
    expect(on).toBe(9); // 6 + 3
    expect(html).toContain('domino');
  });

  it('orients six pips with the domino', () => {
    const horizontal = renderToStaticMarkup(<Domino tile={{ a: 6, b: 6 }} orientation="h" />);
    const vertical = renderToStaticMarkup(<Domino tile={{ a: 6, b: 6 }} orientation="v" />);

    expect(pipPattern(horizontal, 0)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(pipPattern(vertical, 0)).toEqual([
      true,
      false,
      true,
      true,
      false,
      true,
      true,
      false,
      true,
    ]);
  });

  it('marks doubles with the double frame', () => {
    const html = renderToStaticMarkup(<Domino tile={{ a: 5, b: 5 }} />);
    expect(html).toContain('domino-double');
    expect((html.match(/pip on/g) ?? []).length).toBe(10); // 5 + 5
  });

  it('renders a face-down tile with no pips', () => {
    const html = renderToStaticMarkup(<Domino tile={{ a: 6, b: 6 }} faceDown />);
    expect(html).toContain('domino-facedown');
    expect(html).not.toContain('pip on');
  });

  it('raises and enables legal tiles only', () => {
    const legal = renderToStaticMarkup(<Domino tile={{ a: 1, b: 0 }} legal onClick={() => {}} />);
    const illegal = renderToStaticMarkup(<Domino tile={{ a: 1, b: 0 }} />);
    expect(legal).toContain('domino-legal');
    expect(legal).toContain('domino-clickable');
    expect(illegal).not.toContain('domino-legal');
  });
});

describe('MarkTally', () => {
  it('reveals only the first stroke of A for one mark', () => {
    const html = renderToStaticMarkup(<MarkTally marks={1} />);
    expect(html).toContain('aria-label="1 mark"');
    expect(html).toContain('class="mark-tally"');
    expect([...html.matchAll(/<line\b/g)]).toHaveLength(1);
  });

  it('keeps the base styling class when a caller adds a custom class', () => {
    const html = renderToStaticMarkup(<MarkTally marks={1} className="match-mark-tally" />);
    expect(html).toContain('class="mark-tally match-mark-tally"');
  });

  it('spells ALL with seven tally strokes at seven marks', () => {
    const html = renderToStaticMarkup(<MarkTally marks={7} />);
    expect(html).toContain('aria-label="7 marks"');
    expect([...html.matchAll(/<line\b/g)]).toHaveLength(7);
  });
});

describe('ScoreBoard', () => {
  it('marks score milestones and contract changes for brief entrances', () => {
    const html = renderToStaticMarkup(<ScoreBoard view={mockView()} />);
    expect(html).toContain('class="score-marks score-milestone"');
    expect(html).toContain('class="score-contract score-transition"');
  });

  it('shows marks tallied to spell ALL and the current contract', () => {
    const html = renderToStaticMarkup(<ScoreBoard view={mockView()} />);
    expect(html).toContain('aria-label="3 marks"'); // us has 3 marks
    expect(html).toContain('class="mark-tally"'); // scoreboard SVGs need visible strokes
    expect(html).toContain('Bid 35');
    expect(html).toContain('Ann &amp; Cid'); // us partnership
    expect(html).toContain('Bob &amp; Dee'); // them partnership
    expect(html).toContain('Trump: 6');
  });

  it('shows each seat’s bid, passed, or waiting status during bidding', () => {
    const view = mockView({
      phase: 'bidding',
      bidTurn: 2,
      bids: [{ value: 30, nello: false }, 'pass', null, { value: 42, nello: true }],
    });
    const html = renderToStaticMarkup(<ScoreBoard view={view} />);
    expect(html).toContain('Ann');
    expect(html).toContain('Bid 30');
    expect(html).toContain('Passed');
    expect(html).toContain('Waiting');
    expect(html).toContain('Nello · 42');
    expect(html).toContain('aria-current="step"');
  });

  it('keeps the winning bid under the declarer’s name through the hand', () => {
    const view = mockView({ phase: 'playing' });
    const html = renderToStaticMarkup(<ScoreBoard view={view} />);
    expect(html).toContain('Bob</span><span class="bid-summary-value">Bid 35');

    const handOver = mockView({ phase: 'hand-over' });
    const handOverHtml = renderToStaticMarkup(<ScoreBoard view={handOver} />);
    expect(handOverHtml).toContain('Bob</span><span class="bid-summary-value">Bid 35');
  });

  it('shows the Nello contract when bid', () => {
    const view = mockView({
      contract: { bid: 42, nello: true, marks: 1, declarer: 0 },
      trumpCall: null,
    });
    const html = renderToStaticMarkup(<ScoreBoard view={view} />);
    expect(html).toContain('Nello');
  });
});

describe('TrickArea', () => {
  it('positions played tiles by seat relative to the viewer', () => {
    const html = renderToStaticMarkup(<TrickArea view={mockView()} />);
    expect(html).toContain('trick-top');
    expect(html).toContain('trick-left');
    expect(html).toContain('trick-right');
    expect(html).toContain('trick-bottom');
    // Two tiles played (seats 1 and 2); the rest are empty slots.
    expect((html.match(/domino-played/g) ?? []).length).toBe(2);
  });
});

describe('Hand', () => {
  it("renders only the viewer's tiles and marks the legal ones", () => {
    const view = mockView({
      turn: 0,
      legalTiles: [
        { a: 6, b: 6 },
        { a: 6, b: 5 },
      ],
    });
    const html = renderToStaticMarkup(<Hand view={view} onPlay={() => {}} />);
    // 7 tiles in hand.
    expect((html.match(/<button/g) ?? []).length).toBe(7);
    // Two legal tiles raised.
    expect((html.match(/domino-legal/g) ?? []).length).toBe(2);
  });

  it("marks nothing legal when it is not the viewer's turn", () => {
    const view = mockView({ turn: 2 });
    const html = renderToStaticMarkup(<Hand view={view} onPlay={() => {}} />);
    expect((html.match(/domino-legal/g) ?? []).length).toBe(0);
  });

  it('waits for a trump choice before enabling the opening lead', () => {
    const view = mockView({
      turn: 0,
      mustCallTrump: true,
      legalTiles: [{ a: 6, b: 6 }],
    });
    const waiting = renderToStaticMarkup(<Hand view={view} onPlay={() => {}} />);
    expect(waiting).not.toContain('domino-legal');

    const ready = renderToStaticMarkup(<Hand view={view} onPlay={() => {}} canLeadWithTrump />);
    expect(ready).toContain('domino-legal');
  });
});

describe('TrickPile', () => {
  it('shows won tricks in play order', () => {
    const view = mockView({
      completedTricks: [
        {
          plays: [
            { seat: 0, tile: { a: 6, b: 6 } },
            { seat: 1, tile: { a: 5, b: 5 } },
            { seat: 2, tile: { a: 4, b: 4 } },
            { seat: 3, tile: { a: 3, b: 3 } },
          ],
          leader: 0,
          winner: 0,
          points: { us: 13, them: 0 },
        },
      ],
    });
    const html = renderToStaticMarkup(<TrickPile view={view} />);
    expect(html).toContain('trick-mini');
    expect((html.match(/domino domino-/g) ?? []).length).toBe(4);
  });

  it('stacks mark bids into a single stack showing only the last trick', () => {
    const trick = {
      plays: [
        { seat: 0, tile: { a: 6, b: 6 } },
        { seat: 1, tile: { a: 5, b: 5 } },
        { seat: 2, tile: { a: 4, b: 4 } },
        { seat: 3, tile: { a: 3, b: 3 } },
      ],
      leader: 0,
      winner: 0,
      points: { us: 13, them: 0 },
    };
    const view = mockView({ stackedTricks: true, completedTricks: [trick, trick, trick] });
    const html = renderToStaticMarkup(<TrickPile view={view} />);
    expect(html).toContain('trick-pile-stacked');
    expect(html).toContain('×3');
    // Only one trick's worth of dominoes is shown.
    expect((html.match(/domino domino-/g) ?? []).length).toBe(4);
  });
});

describe('BidPanel', () => {
  it('shows the ladder, Nello, and pass only to the bidder', () => {
    const view = mockView({
      phase: 'bidding',
      bidTurn: 0,
      legalBids: [30, 31, 32],
      legalNelloBids: [42],
      minBid: 30,
    });
    const html = renderToStaticMarkup(<BidPanel view={view} onBid={() => {}} onPass={() => {}} />);
    expect(html).toContain('minimum 30');
    expect(html).toContain('>31<');
    expect(html).toContain('Nello · 42 (1 mark)');
    expect((html.match(/bid-nello/g) ?? []).length).toBe(1);
    expect(html).toContain('Pass');
    // Not the bidder's turn → no panel.
    const other = mockView({ phase: 'bidding', bidTurn: 1, legalBids: [30] });
    expect(renderToStaticMarkup(<BidPanel view={other} onBid={() => {}} onPass={() => {}} />)).toBe(
      '',
    );
  });

  it('shows every legal Nello level with its value and stake', () => {
    const view = mockView({
      phase: 'bidding',
      bidTurn: 0,
      legalBids: [30, 31, 32, 42, 84],
      legalNelloBids: [42, 84],
      minBid: 30,
    });
    const html = renderToStaticMarkup(<BidPanel view={view} onBid={() => {}} onPass={() => {}} />);

    expect(html).toContain('Nello · 42 (1 mark)');
    expect(html).toContain('Nello · 84 (2 marks)');
    expect((html.match(/bid-nello/g) ?? []).length).toBe(2);
    expect(html).toContain('>31<');
    expect(html).toContain('Pass');
  });

  it('hides Pass in the forced left-on turn even if the hint flag is stale', () => {
    const view = mockView({
      phase: 'bidding',
      allPassMode: 'left-on',
      seat: 0,
      dealer: 0,
      bidTurn: 0,
      bids: [null, null, null, null],
      legalBids: [30],
    });
    const html = renderToStaticMarkup(<BidPanel view={view} onBid={() => {}} onPass={() => {}} />);
    expect(html).toContain('must bid');
    expect(html).not.toContain('Pass');
  });

  it('still allows the dealer to pass on their ordinary left-on turn', () => {
    const view = mockView({
      phase: 'bidding',
      allPassMode: 'left-on',
      seat: 0,
      dealer: 0,
      bidTurn: 0,
      bids: ['pass', 'pass', 'pass', null],
      legalBids: [30],
    });
    const html = renderToStaticMarkup(<BidPanel view={view} onBid={() => {}} onPass={() => {}} />);
    expect(html).toContain('Pass');
  });
});

describe('TrumpPicker', () => {
  it('offers the eight calls only when the declarer must call', () => {
    const view = mockView({ mustCallTrump: true, phase: 'playing', turn: 0, declarer: 0 });
    const html = renderToStaticMarkup(
      <TrumpPicker view={view} selectedSuit={null} onSelect={() => {}} />,
    );
    expect(html).toContain('Choose trumps and your opening lead');
    expect(html).toContain('Choose a trump suit');
    expect((html.match(/trump-btn/g) ?? []).length).toBe(8); // 7 pips + doubles
    expect((html.match(/<button\b/g) ?? []).length).toBe(8); // pip art is not nested interactive UI
    // Not required → no picker.
    const no = mockView({ mustCallTrump: false });
    expect(
      renderToStaticMarkup(<TrumpPicker view={no} selectedSuit={null} onSelect={() => {}} />),
    ).toBe('');
  });

  it('marks the selected call and explains the next step', () => {
    const view = mockView({ mustCallTrump: true, phase: 'playing', turn: 0, declarer: 0 });
    const html = renderToStaticMarkup(
      <TrumpPicker view={view} selectedSuit={6} onSelect={() => {}} />,
    );
    expect(html).toContain('6s selected');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('trump-btn-selected');
  });
});

describe('NelloPanel', () => {
  it('offers the two doubles modes only to the Nello declarer', () => {
    const view = mockView({ phase: 'nello-doubles', declarer: 0, seat: 0 });
    const html = renderToStaticMarkup(<NelloPanel view={view} onChoose={() => {}} />);
    expect(html).toContain('High in their own suit');
    expect(html).toContain('A suit of their own');
    const other = mockView({ phase: 'nello-doubles', declarer: 1, seat: 0 });
    expect(renderToStaticMarkup(<NelloPanel view={other} onChoose={() => {}} />)).toBe('');
  });
});
