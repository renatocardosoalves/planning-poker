/**
 * End-to-end latency (Principle III, SC-003, research R10): from the pointerdown on a card in
 * browser A to the moment browser B's DOM shows that A voted (or withdrew). Both stamps are
 * taken inside the pages with performance.timeOrigin + performance.now(), on the same machine,
 * so polling from the test never adds to the measured time.
 */
import { expect, test } from "@playwright/test";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { createParticipant, createRoomAs, currentStory } from "./support/fixtures";

const WARM_UP = 5;
const MEASURED = 50;
const P95_LIMIT_MS = 300;

declare global {
  interface Window {
    __pointerDowns?: number[];
    __voteChanges?: { participantId: string; value: string | null; at: number }[];
  }
}

function percentile(samples: readonly number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)] ?? Number.NaN;
}

test("a vote appears for the other person with p95 below 300 ms", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "measured once, on desktop Chromium");
  test.setTimeout(120_000);

  const ana = await createParticipant(browser, "Ana");
  const beto = await createParticipant(browser, "Beto");

  // A: stamp every pointerdown on a card or button, before React handles it.
  await ana.page.addInitScript(() => {
    window.__pointerDowns = [];
    window.addEventListener(
      "pointerdown",
      () => window.__pointerDowns?.push(performance.timeOrigin + performance.now()),
      { capture: true },
    );
  });
  // B: stamp every change of a participant's "already voted" state in the DOM.
  await beto.page.addInitScript(() => {
    window.__voteChanges = [];
    new MutationObserver((mutations) => {
      const at = performance.timeOrigin + performance.now();
      for (const mutation of mutations) {
        const row = mutation.target as Element;
        window.__voteChanges?.push({
          participantId: row.getAttribute("data-participant-id") ?? "",
          value: row.getAttribute("data-has-voted"),
          at,
        });
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-has-voted"] });
  });

  const roomUrl = await createRoomAs(ana.page, "Ana");
  await beto.joinRoom(roomUrl);
  await ana.page.getByLabel(texts.story.titleLabel).fill("Login com e-mail");
  await ana.page.getByRole("button", { name: texts.story.submit }).click();
  await expect(currentStory(beto.page)).toContainText("Login com e-mail");

  const anaId = await ana.page
    .getByRole("listitem")
    .filter({ hasText: texts.participants.you })
    .getAttribute("data-participant-id");
  if (anaId === null) throw new Error("Ana's row has no participant id");

  const card = ana.page.getByRole("radio", { name: cardLabel(5) });
  const retract = ana.page.getByRole("button", { name: texts.deck.retract });
  const changesOfAna = () =>
    beto.page.evaluate(
      (id) => (window.__voteChanges ?? []).filter((c) => c.participantId === id),
      anaId,
    );
  await ana.page.evaluate(() => (window.__pointerDowns = []));
  const before = (await changesOfAna()).length;

  for (let i = 0; i < WARM_UP + MEASURED; i++) {
    const voting = i % 2 === 0;
    await (voting ? card : retract).click();
    await expect
      .poll(async () => (await changesOfAna()).length - before, { timeout: 5_000 })
      .toBe(i + 1);
  }

  const downs = await ana.page.evaluate(() => window.__pointerDowns ?? []);
  const changes = (await changesOfAna()).slice(before);
  expect(downs).toHaveLength(WARM_UP + MEASURED);
  expect(changes.map((c) => c.value)).toEqual(
    Array.from({ length: WARM_UP + MEASURED }, (_, i) => (i % 2 === 0 ? "true" : "false")),
  );

  const samples = changes.map((change, i) => change.at - (downs[i] ?? Number.NaN)).slice(WARM_UP);
  const p50 = percentile(samples, 0.5);
  const p95 = percentile(samples, 0.95);
  const max = Math.max(...samples);
  const summary = `n=${String(samples.length)} p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms max=${max.toFixed(1)}ms`;
  testInfo.annotations.push({ type: "latency", description: summary });
  console.log(`[latency] browser vote → other browser: ${summary}`);

  expect(p95).toBeLessThan(P95_LIMIT_MS);
  await Promise.all([ana.close(), beto.close()]);
});
