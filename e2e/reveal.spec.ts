/**
 * Critical flow "reveal votes" (Principle II, User Story 2, quickstart V2): everyone sees the
 * same votes, average, distribution and consensus, computed by the server (FR-015 to FR-021).
 */
import { expect, test } from "@playwright/test";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { distributionRows, reveal, roomWithStory, voteAll } from "./support/rooms";

test("reveals 3, 5, 5, ? to everyone with average 4,3 and no consensus", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto", "Caio", "Duda"]);
  const [ana] = room.people;
  if (ana === undefined) throw new Error("missing Ana");

  // "Revelar votos" is unavailable until someone votes (FR-015).
  const revealButton = ana.page.getByRole("button", { name: texts.facilitator.reveal });
  await expect(revealButton).toHaveAttribute("aria-disabled", "true");
  await expect(ana.page.getByText(texts.facilitator.revealUnavailable)).toBeVisible();

  await voteAll(room, [3, 5, 5, "?"]);
  await expect(revealButton).toHaveAttribute("aria-disabled", "false");
  await reveal(room);

  for (const person of room.people) {
    const result = person.page.getByRole("region", { name: texts.result.heading });
    await expect(result).toContainText("4,3");
    await expect(result).toContainText(texts.result.noConsensus);
    expect(await distributionRows(person.page)).toEqual([
      ["3", texts.result.voteCount(1)],
      ["5", texts.result.voteCount(2)],
      ["?", texts.result.voteCount(1)],
    ]);
    const cards = person.page.getByRole("region", { name: texts.result.cardsHeading });
    for (const name of ["Ana", "Beto", "Caio", "Duda"]) await expect(cards).toContainText(name);
    // The deck is closed until a new round (FR-016).
    await expect(person.page.getByRole("radio", { name: cardLabel(8) })).toBeDisabled();
    await expect(person.page.getByText(texts.deck.revealedHint)).toBeVisible();
  }
  await room.close();
});

test("highlights the consensus for 8, 8, 8, ☕", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto", "Caio", "Duda"]);
  await voteAll(room, [8, 8, 8, "☕"]);
  await reveal(room);

  for (const person of room.people) {
    const result = person.page.getByRole("region", { name: texts.result.heading });
    await expect(result).toContainText(texts.result.consensus(8));
    await expect(result).toContainText("8,0");
  }
  await room.close();
});

test("shows average 5,0 and no consensus for 5, ?, ?", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto", "Caio"]);
  await voteAll(room, [5, "?", "?"]);
  await reveal(room);

  for (const person of room.people) {
    const result = person.page.getByRole("region", { name: texts.result.heading });
    await expect(result).toContainText("5,0");
    await expect(result).toContainText(texts.result.noConsensus);
  }
  await room.close();
});

test("shows the average as unavailable when only ? and ☕ were voted", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  await voteAll(room, ["?", "☕"]);
  await reveal(room);

  for (const person of room.people) {
    const result = person.page.getByRole("region", { name: texts.result.heading });
    await expect(result).toContainText("—");
    await expect(result).toContainText(texts.result.noConsensus);
  }
  await room.close();
});
