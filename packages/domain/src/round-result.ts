/**
 * The result of a revealed round, always computed on the server (FR-021, research R8).
 */
import { DECK, isNumericCard } from "./cards.js";
import type { Card, NumericCard } from "./protocol.js";
import type { RoundResult } from "./room.js";

const NUMERIC_DECK: readonly NumericCard[] = DECK.filter(isNumericCard);

/** FR-020: at least 2 numeric votes, all equal; "?" and "☕" do not prevent it. */
function consensusOf(numeric: readonly NumericCard[]): NumericCard | null {
  const [first] = numeric;
  if (first === undefined || numeric.length < 2) return null;
  return numeric.every((card) => card === first) ? first : null;
}

/**
 * FR-023: the numeric card nearest to the average, the higher one on a tie. With n numeric
 * votes adding up to `sum`, the distance of card c is |c × n − sum| = n × |c − average|: small
 * integers only, so ties are exact and never depend on floating-point rounding.
 */
function nearestCard(numeric: readonly NumericCard[]): NumericCard | null {
  if (numeric.length === 0) return null;
  const n = numeric.length;
  const sum = numeric.reduce<number>((total, card) => total + card, 0);
  let best: NumericCard | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const card of NUMERIC_DECK) {
    const distance = Math.abs(card * n - sum);
    // The deck is ascending, so `<=` keeps the higher card on a tie.
    if (distance <= bestDistance) {
      best = card;
      bestDistance = distance;
    }
  }
  return best;
}

export function computeRoundResult(cards: readonly Card[]): RoundResult {
  const numeric = cards.filter(isNumericCard);
  const sum = numeric.reduce<number>((total, card) => total + card, 0);
  const consensus = consensusOf(numeric);

  return {
    // FR-018: plain mean of the numeric votes, unrounded; the UI formats it (4,3).
    average: numeric.length === 0 ? null : sum / numeric.length,
    // FR-019: deck order, only the cards somebody chose, "?" and "☕" included.
    distribution: DECK.map((card) => ({
      card,
      count: cards.filter((voted) => voted === card).length,
    })).filter((entry) => entry.count > 0),
    consensus,
    suggestedEstimate: consensus ?? nearestCard(numeric),
  };
}
