/**
 * Critical flow "start a new round" and the story queue (Principle II, User Story 3,
 * quickstart V3, SC-009): restart a round, record the final estimate with the server's
 * suggestion, skip a story and advance through the pending ones.
 */
import { expect, test } from "@playwright/test";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { currentStory } from "./support/fixtures";
import {
  addStories,
  expectCurrentStory,
  openFinalizeDialog,
  reveal,
  roomWithStory,
  storyRow,
  voteAll,
} from "./support/rooms";

test("restarts, records, skips and advances through the queue", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"], "História 1");
  const [ana, beto] = room.people;
  if (ana === undefined || beto === undefined) throw new Error("missing people");
  await addStories(room, ["História 2", "História 3"]);
  for (const person of room.people) {
    await expect(storyRow(person.page, "História 1")).toContainText(texts.queue.current);
    await expect(storyRow(person.page, "História 2")).toContainText(texts.queue.pending);
  }

  // Restart: the votes are cleared for everyone and they can vote again (scenario 1).
  await voteAll(room, [3, 5]);
  await reveal(room);
  await ana.page.getByRole("button", { name: texts.facilitator.reset }).click();
  await expectCurrentStory(room, "História 1");
  for (const person of room.people) {
    await expect(
      person.page.getByRole("radio", { name: cardLabel(3), exact: true }),
    ).not.toBeChecked();
  }
  await expect(ana.page.getByText(texts.facilitator.votedCount(0))).toBeVisible();

  // Consensus in 5: 5 is suggested; recording it moves everyone to the next story (2, 5, 6).
  await voteAll(room, [5, 5]);
  await reveal(room);
  let dialog = await openFinalizeDialog(room);
  await expect(dialog.getByRole("radio", { name: cardLabel(5), exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: texts.finalize.submit }).click();
  await expectCurrentStory(room, "História 2");
  for (const person of room.people) {
    await expect(storyRow(person.page, "História 1")).toContainText(texts.queue.estimated(5));
  }

  // 5 and 8 suggest 8 (tie → higher); the facilitator picks 5 instead (scenario 3).
  await voteAll(room, [5, 8]);
  await reveal(room);
  dialog = await openFinalizeDialog(room);
  await expect(dialog.getByRole("radio", { name: cardLabel(8), exact: true })).toBeChecked();
  await dialog.getByRole("radio", { name: cardLabel(5), exact: true }).check();
  await dialog.getByRole("button", { name: texts.finalize.submit }).click();
  await expectCurrentStory(room, "História 3");
  await expect(storyRow(beto.page, "História 2")).toContainText(texts.queue.estimated(5));

  // Only ? and ☕: no suggestion; the facilitator skips the story (scenarios 4 and 7).
  await voteAll(room, ["?", "☕"]);
  await reveal(room);
  dialog = await openFinalizeDialog(room);
  await expect(dialog.getByText(texts.finalize.noSuggestion)).toBeVisible();
  for (const radio of await dialog.getByRole("radio").all()) await expect(radio).not.toBeChecked();
  await dialog.getByRole("button", { name: texts.finalize.skip }).click();
  await expect(dialog).toHaveCount(0);
  for (const person of room.people) {
    await expect(storyRow(person.page, "História 3")).toContainText(texts.queue.skipped);
    await expect(currentStory(person.page)).toHaveCount(0);
  }
  await expect(ana.page.getByText(texts.room.newStoryHint)).toBeVisible();
  await expect(beto.page.getByText(texts.room.waitingForNewStory)).toBeVisible();

  // Edit and remove a pending story (FR-009).
  await addStories(room, ["História 4", "História 5"]);
  await expectCurrentStory(room, "História 4");
  await ana.page.getByRole("button", { name: texts.queue.editLabel("História 5") }).click();
  const editor = ana.page.getByRole("form", { name: texts.story.editHeading });
  await expect(editor.getByLabel(texts.story.titleLabel)).toHaveValue("História 5");
  await expect(editor.getByLabel(texts.story.titleLabel)).toBeFocused();
  await editor.getByLabel(texts.story.titleLabel).fill("História 5 revisada");
  await editor.getByLabel(texts.story.descriptionLabel).fill("Nova descrição");
  await editor.getByRole("button", { name: texts.story.save }).click();
  await expect(editor).toHaveCount(0);
  for (const person of room.people) {
    await expect(storyRow(person.page, "História 5 revisada")).toBeVisible();
  }
  await expect(beto.page.getByRole("button", { name: texts.queue.edit })).toHaveCount(0);

  await ana.page
    .getByRole("button", { name: texts.queue.removeLabel("História 5 revisada") })
    .click();
  for (const person of room.people) {
    await expect(storyRow(person.page, "História 5 revisada")).toHaveCount(0);
    await expect(person.page.locator("[data-story-id]")).toHaveCount(4);
  }
  await room.close();
});

test("estimates 10 stories in a row with 5 people, without reloading (SC-009)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const room = await roomWithStory(browser, ["Ana", "Beto", "Caio", "Duda", "Eva"], "Item 01");
  const titles = Array.from({ length: 10 }, (_, i) => `Item ${String(i + 1).padStart(2, "0")}`);
  await addStories(room, titles.slice(1));
  const estimates = [1, 2, 3, 5, 8, 13, 21, 0, 3, 5] as const;

  for (const [i, estimate] of estimates.entries()) {
    await expectCurrentStory(room, titles[i] ?? "");
    await voteAll(room, [estimate, estimate, estimate, estimate, estimate]);
    await reveal(room);
    const dialog = await openFinalizeDialog(room);
    await expect(
      dialog.getByRole("radio", { name: cardLabel(estimate), exact: true }),
    ).toBeChecked();
    await dialog.getByRole("button", { name: texts.finalize.submit }).click();
    await expect(dialog).toHaveCount(0);
  }

  for (const person of room.people) {
    await expect(currentStory(person.page)).toHaveCount(0);
    for (const [i, estimate] of estimates.entries()) {
      await expect(storyRow(person.page, titles[i] ?? "")).toContainText(
        texts.queue.estimated(estimate),
      );
    }
  }
  await room.close();
});
