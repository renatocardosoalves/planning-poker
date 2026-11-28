import { describe, expect, it } from "vitest";
import { DECK, isCard, isNumericCard } from "../src/cards.js";

describe("DECK (FR-011)", () => {
  it("is exactly the fixed Fibonacci deck, in order", () => {
    expect(DECK).toEqual([0, 1, 2, 3, 5, 8, 13, 21, "?", "☕"]);
  });
});

describe("isCard", () => {
  it.each(DECK)("accepts the deck card %s", (card) => {
    expect(isCard(card)).toBe(true);
  });

  it.each([4, "5", "0", 34, -1, 1.5, "coffee", "", null, undefined, {}, [5], { card: 5 }])(
    "rejects %j",
    (value) => {
      expect(isCard(value)).toBe(false);
    },
  );
});

describe("isNumericCard", () => {
  it.each([0, 1, 2, 3, 5, 8, 13, 21] as const)("is true for %s", (card) => {
    expect(isNumericCard(card)).toBe(true);
  });

  it.each(["?", "☕"] as const)("is false for %s", (card) => {
    expect(isNumericCard(card)).toBe(false);
  });
});
