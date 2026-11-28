/**
 * Critical flows "create a room", "join the room" and "vote" (Principle II, User Story 1,
 * quickstart V1), with vote secrecy checked on everything the browser receives (SC-004).
 */
import type { RoomView } from "@planning-poker/domain";
import { expect, test, type Page } from "@playwright/test";
import { cardLabel, errorMessages, texts } from "../apps/web/src/i18n/pt-BR";
import { createParticipant, createRoomAs, currentStory } from "./support/fixtures";
import { recordSocketPackets, type ReceivedPacket } from "./support/socket-packets";

function participantRow(page: Page, name: string) {
  return page.getByRole("listitem").filter({ hasText: name });
}

const PARTICIPANT_KEYS = ["connected", "displayName", "hasVoted", "id", "isFacilitator"];

/** Structural check: while voting, no view carries any vote except the viewer's own. */
function expectNoForeignVote(packets: readonly ReceivedPacket[], ownVotes: readonly unknown[]) {
  const states = packets.filter((p) => p.event === "room:state");
  expect(states.length).toBeGreaterThan(0);
  for (const { payload } of states) {
    const view = payload as RoomView;
    if (view.round !== null) {
      expect(Object.keys(view.round).sort()).toEqual(["number", "status", "votedCount"]);
    }
    for (const participant of view.participants) {
      expect(Object.keys(participant).sort()).toEqual(PARTICIPANT_KEYS);
    }
    expect(ownVotes).toContain(view.me?.vote ?? null);
  }
  for (const { event, payload } of packets) {
    if (event === "room:event") expect(JSON.stringify(payload)).not.toContain("card");
  }
}

test("create, join and vote blind", async ({ browser }) => {
  const ana = await createParticipant(browser, "Ana");
  const beto = await createParticipant(browser, "Beto");
  await ana.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const anaPackets = recordSocketPackets(ana.page);

  // Create the room and copy the link with one action (FR-001, FR-002).
  const roomUrl = await createRoomAs(ana.page, "Ana");
  await ana.page.getByRole("button", { name: texts.room.copyLink }).click();
  await expect(ana.page.locator("header").getByText(texts.room.linkCopied)).toBeVisible();
  expect(await ana.page.evaluate(() => navigator.clipboard.readText())).toBe(roomUrl);

  // Join with a name only (FR-003); both see both, with the facilitator marked (FR-005).
  await beto.joinRoom(roomUrl);
  for (const page of [ana.page, beto.page]) {
    await expect(participantRow(page, "Ana")).toContainText(texts.participants.facilitator);
    await expect(participantRow(page, "Beto")).toBeVisible();
  }

  // The facilitator registers the current story (User Story 1, scenario 3).
  await ana.page.getByLabel(texts.story.titleLabel).fill("Login com e-mail");
  await ana.page.getByRole("button", { name: texts.story.submit }).click();
  for (const page of [ana.page, beto.page]) {
    await expect(currentStory(page)).toContainText("Login com e-mail");
  }
  await expect(beto.page.getByRole("button", { name: texts.story.submit })).toHaveCount(0);

  // The facilitator votes too (FR-006); Beto only sees that she voted.
  await ana.page.getByRole("radio", { name: cardLabel(3) }).click();
  await expect(participantRow(beto.page, "Ana")).toContainText(texts.participants.voted);

  // Beto picks 5, changes to 8, then withdraws; Ana follows "already voted" only (FR-012).
  await beto.page.getByRole("radio", { name: cardLabel(5) }).click();
  await expect(participantRow(ana.page, "Beto")).toContainText(texts.participants.voted);
  await beto.page.getByRole("radio", { name: cardLabel(8) }).click();
  await expect(beto.page.getByRole("radio", { name: cardLabel(8) })).toBeChecked();
  await expect(participantRow(ana.page, "Beto")).toContainText(texts.participants.voted);
  await beto.page.getByRole("button", { name: texts.deck.retract }).click();
  await expect(participantRow(ana.page, "Beto")).toContainText(texts.participants.notVoted);
  await expect(beto.page.getByRole("radio", { name: cardLabel(8) })).not.toBeChecked();

  // Nothing Ana's browser received carries Beto's vote, on either transport (SC-004).
  expectNoForeignVote(anaPackets, [null, 3]);

  await Promise.all([ana.close(), beto.close()]);
});

test("refuses a name already in the room", async ({ browser }) => {
  const ana = await createParticipant(browser, "Ana");
  const roomUrl = await createRoomAs(ana.page, "Ana");
  const other = await createParticipant(browser, "ana");

  await other.page.goto(roomUrl);
  await other.page.getByLabel(texts.room.nameLabel).fill("ANA");
  await other.page.getByRole("button", { name: texts.room.join }).click();

  await expect(other.page.getByRole("alert")).toHaveText(errorMessages.NAME_TAKEN);
  await Promise.all([ana.close(), other.close()]);
});

test("shows a clear message for a room that does not exist", async ({ page }) => {
  await page.goto("/r/AAAAAAAAAAAAAAAAAAAAAA");

  await expect(page.getByText(texts.room.notFound)).toBeVisible();
  await page.getByRole("link", { name: texts.room.createNewRoom }).click();
  await expect(page.getByRole("button", { name: texts.home.createRoom })).toBeVisible();
});
