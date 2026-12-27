/** A mock PlayerView for rendering the table components in tests. */
import type { PlayerView, Tile } from '@forty-two/core';

export function mockView(overrides: Partial<PlayerView> = {}): PlayerView {
  const base: PlayerView = {
    seat: 0,
    inHand: true,
    names: ['Ann', 'Bob', 'Cid', 'Dee'],
    connected: [true, true, true, true],
    ready: [true, true, true, true],
    hostSeat: 0,
    allPassMode: 'thrown-in',
    handNumber: 3,
    phase: 'playing',
    dealer: 2,
    handsCounts: [7, 7, 7, 7],
    yourHand: [
      { a: 6, b: 6 },
      { a: 6, b: 5 },
      { a: 5, b: 4 },
      { a: 4, b: 3 },
      { a: 3, b: 2 },
      { a: 2, b: 1 },
      { a: 1, b: 0 },
    ],
    partnerFaceDown: false,
    bids: [null, null, null, null],
    bidTurn: null,
    legalBids: [],
    legalNelloBids: [],
    minBid: null,
    mustBid: false,
    contract: { bid: 35, nello: false, marks: 1, declarer: 1 },
    declarer: 1,
    trumpCall: 6,
    doublesMode: null,
    currentTrick: [
      { seat: 1, tile: { a: 6, b: 4 } },
      { seat: 2, tile: { a: 5, b: 3 } },
    ],
    leader: 1,
    turn: 3,
    legalTiles: [
      { a: 6, b: 3 },
      { a: 6, b: 2 },
    ],
    mustCallTrump: false,
    completedTricks: [],
    stackedTricks: false,
    tricksUs: 2,
    tricksThem: 1,
    pointsUs: 17,
    pointsThem: 9,
    thrownIn: false,
    matchMarks: { us: 3, them: 1 },
    matchWinner: null,
  };
  return { ...base, ...overrides };
}

export function tile(a: number, b: number): Tile {
  return { a, b };
}
