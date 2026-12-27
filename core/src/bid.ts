/**
 * The bidding ladder (§5).
 *
 * - One round of bidding, starting with the dealer's left, one turn each.
 * - Minimum bid 30; each bid higher than the previous.
 * - Bids run 30, 31, … up to 42. Above 42, bids are marks: 84, 126, 168,
 *   210 — each subsequent raise goes one mark higher.
 * - The highest opening bid is two marks (84); the ceiling is five marks
 *   (210), which cannot be overcalled.
 * - Nello may be bid instead of a number at one mark (42) or higher (§10).
 * - All four pass: thrown in (default) or left on (host toggle).
 */

export const MIN_BID = 30;
export const MAX_NUMBER_BID = 42;
export const MARK_BIDS = [84, 126, 168, 210] as const;
export const OPENING_CEILING = 84;
export const MAX_MARKS = 5;

/** Marks at stake for a bid value: 30–42 → 1 mark; 84+ → bid/42. */
export function marksOf(bid: number): number {
  return bid <= MAX_NUMBER_BID ? 1 : bid / MAX_NUMBER_BID;
}

function numberRange(from: number, to: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to; v++) out.push(v);
  return out;
}

/**
 * Legal number bids given the previous bid (null = opening).
 * Opening: 30..42 plus 84 (the opening ceiling).
 * From a number bid: any higher number up to 42, plus a jump to 84.
 * From a mark bid: exactly one mark higher. From 210: nothing.
 */
export function legalBids(previous: number | null): number[] {
  if (previous === null) {
    return [...numberRange(MIN_BID, MAX_NUMBER_BID), OPENING_CEILING];
  }
  if (previous < MAX_NUMBER_BID) {
    return [...numberRange(previous + 1, MAX_NUMBER_BID), OPENING_CEILING];
  }
  if (previous === MAX_NUMBER_BID) {
    // From 42 (one mark) the only raise is two marks (84).
    return [MARK_BIDS[0] as number];
  }
  const idx = MARK_BIDS.indexOf(previous as (typeof MARK_BIDS)[number]);
  if (idx < 0 || idx === MARK_BIDS.length - 1) return [];
  return [MARK_BIDS[idx + 1] as number];
}

/** Legal Nello bids: any legal bid value of one mark (42) or higher (§10). */
export function legalNelloBids(previous: number | null): number[] {
  return legalBids(previous).filter((v) => v >= MAX_NUMBER_BID);
}

export function isLegalBid(
  previous: number | null,
  value: number,
  nello: boolean,
): boolean {
  if (nello) return legalNelloBids(previous).includes(value);
  return legalBids(previous).includes(value);
}

/** The minimum bid hint for the UI: lowest legal bid, or null when none. */
export function minBid(previous: number | null): number | null {
  const options = legalBids(previous);
  return options.length > 0 ? (options[0] as number) : null;
}