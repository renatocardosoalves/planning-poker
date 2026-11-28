import { describe, expect, it } from "vitest";
import type { Card, NumericCard } from "../src/protocol.js";
import { computeRoundResult } from "../src/round-result.js";

type Expected = {
  average: number | null;
  distribution: [Card, number][];
  consensus: NumericCard | null;
  suggestedEstimate: NumericCard | null;
};

/** The literal table of data-model.md ("Casos de teste mínimos"), from the spec examples. */
const cases: [string, Card[], Expected][] = [
  [
    "3, 5, 5, ?",
    [3, 5, 5, "?"],
    {
      average: 13 / 3,
      distribution: [
        [3, 1],
        [5, 2],
        ["?", 1],
      ],
      consensus: null,
      suggestedEstimate: 5,
    },
  ],
  [
    "8, 8, 8, ☕",
    [8, 8, 8, "☕"],
    {
      average: 8,
      distribution: [
        [8, 3],
        ["☕", 1],
      ],
      consensus: 8,
      suggestedEstimate: 8,
    },
  ],
  [
    "5, 8 (tie between 5 and 8 → higher)",
    [5, 8],
    {
      average: 6.5,
      distribution: [
        [5, 1],
        [8, 1],
      ],
      consensus: null,
      suggestedEstimate: 8,
    },
  ],
  [
    "5, ?, ? (only one numeric vote: no consensus)",
    [5, "?", "?"],
    {
      average: 5,
      distribution: [
        [5, 1],
        ["?", 2],
      ],
      consensus: null,
      suggestedEstimate: 5,
    },
  ],
  [
    "?, ☕ (no numeric votes)",
    ["?", "☕"],
    {
      average: null,
      distribution: [
        ["?", 1],
        ["☕", 1],
      ],
      consensus: null,
      suggestedEstimate: null,
    },
  ],
  [
    "3, 5 (tie between 3 and 5 → higher)",
    [3, 5],
    {
      average: 4,
      distribution: [
        [3, 1],
        [5, 1],
      ],
      consensus: null,
      suggestedEstimate: 5,
    },
  ],
  ["0, 0", [0, 0], { average: 0, distribution: [[0, 2]], consensus: 0, suggestedEstimate: 0 }],
];

describe("computeRoundResult (FR-018 to FR-020, FR-023)", () => {
  it.each(cases)("%s", (_label, cards, expected) => {
    const result = computeRoundResult(cards);

    if (expected.average === null) {
      expect(result.average).toBeNull();
    } else {
      expect(result.average).toBeCloseTo(expected.average, 10);
    }
    expect(result.distribution).toEqual(
      expected.distribution.map(([card, count]) => ({ card, count })),
    );
    expect(result.consensus).toBe(expected.consensus);
    expect(result.suggestedEstimate).toBe(expected.suggestedEstimate);
  });

  it("lists the distribution in deck order, whatever the voting order", () => {
    const result = computeRoundResult(["☕", 21, "?", 0, 21, 3]);
    expect(result.distribution).toEqual([
      { card: 0, count: 1 },
      { card: 3, count: 1 },
      { card: 21, count: 2 },
      { card: "?", count: 1 },
      { card: "☕", count: 1 },
    ]);
  });

  it("leaves cards nobody chose out of the distribution", () => {
    const cards = computeRoundResult([13]).distribution.map((entry) => entry.card);
    expect(cards).toEqual([13]);
  });

  it("does not let ? and ☕ prevent consensus (FR-020)", () => {
    expect(computeRoundResult([2, "?", 2, "☕", 2]).consensus).toBe(2);
  });

  it("has no consensus when numeric votes differ, even if most agree", () => {
    expect(computeRoundResult([5, 5, 5, 8]).consensus).toBeNull();
  });

  it("suggests the nearest card to the average with exact integer arithmetic", () => {
    // 1, 2, 2 → average 1.666…: |2×3 − 5| = 1 beats |1×3 − 5| = 2.
    expect(computeRoundResult([1, 2, 2]).suggestedEstimate).toBe(2);
    // 13, 21 → average 17: equally far from 13 and 21 (|13×2 − 34| = |21×2 − 34| = 8) → 21.
    expect(computeRoundResult([13, 21]).suggestedEstimate).toBe(21);
    // 0, 1 → average 0.5: tie between 0 and 1 → 1.
    expect(computeRoundResult([0, 1]).suggestedEstimate).toBe(1);
    // 8, 13, 13 → average 11.333…: 13 (distance 5) beats 8 (distance 10).
    expect(computeRoundResult([8, 13, 13]).suggestedEstimate).toBe(13);
  });

  it("uses the consensus value as the suggestion", () => {
    expect(computeRoundResult([21, 21, "?"]).suggestedEstimate).toBe(21);
  });
});
