import type { Card, NumericCard } from "./protocol.js";

/** The fixed Fibonacci deck (FR-011), in display order. */
export const DECK: readonly Card[] = Object.freeze([0, 1, 2, 3, 5, 8, 13, 21, "?", "☕"]);

/** Validates a card received from the network. */
export function isCard(value: unknown): value is Card {
  return (DECK as readonly unknown[]).includes(value);
}

/** Numeric cards count towards the average and the consensus; "?" and "☕" do not. */
export function isNumericCard(card: Card): card is NumericCard {
  return typeof card === "number";
}
