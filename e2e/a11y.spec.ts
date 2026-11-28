/**
 * Automated WCAG 2.2 AA checks on every screen of the critical flows (Principle IV, SC-008),
 * in both the desktop and the 360 px projects. Later user stories add their screens here.
 */
import type {
  AckResult,
  ClientToServerEvents,
  JoinResult,
  ServerToClientEvents,
} from "@planning-poker/domain";
import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { expectNoA11yViolations } from "./support/axe";
import { createParticipant, createRoomAs } from "./support/fixtures";
import { reveal, roomWithStory, voteAll, waitForRevealAnimation } from "./support/rooms";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Fills the room up to `total` people with plain socket.io clients (faster than browsers). */
async function fillRoom(baseURL: string, roomId: string, total: number): Promise<Client[]> {
  const clients: Client[] = [];
  for (let i = 2; i <= total; i++) {
    const client: Client = io(baseURL, { transports: ["websocket"], forceNew: true });
    clients.push(client);
    // emitWithAck() on a timeout-wrapped socket loses the event typing, so the ack is typed here.
    const ack = (await client.timeout(5_000).emitWithAck("room:join", {
      roomId,
      displayName: `Pessoa ${String(i)}`,
    })) as AckResult<JoinResult>;
    expect(ack.ok).toBe(true);
  }
  return clients;
}

test.describe("User Story 1 screens", () => {
  test("home page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: texts.home.createRoom })).toBeVisible();
    await expectNoA11yViolations(page, "home");
  });

  test("name form, also with a validation error", async ({ browser }) => {
    const ana = await createParticipant(browser, "Ana");
    const roomUrl = await createRoomAs(ana.page, "Ana");
    const visitor = await createParticipant(browser, "Beto");

    await visitor.page.goto(roomUrl);
    await expect(visitor.page.getByLabel(texts.room.nameLabel)).toBeVisible();
    await expectNoA11yViolations(visitor.page, "name form");

    await visitor.page.getByRole("button", { name: texts.room.join }).click();
    await expect(visitor.page.getByRole("alert")).toBeVisible();
    await expectNoA11yViolations(visitor.page, "name form with error");

    await Promise.all([ana.close(), visitor.close()]);
  });

  test("room with a current story and hidden votes", async ({ browser }) => {
    const ana = await createParticipant(browser, "Ana");
    const beto = await createParticipant(browser, "Beto");
    const roomUrl = await createRoomAs(ana.page, "Ana");
    await beto.joinRoom(roomUrl);
    await ana.page.getByLabel(texts.story.titleLabel).fill("Login com e-mail");
    await ana.page.getByLabel(texts.story.linkInputLabel).fill("https://exemplo.com/historia/1");
    await ana.page.getByRole("button", { name: texts.story.submit }).click();
    await beto.page.getByRole("radio", { name: cardLabel(5) }).click();
    await expect(ana.page.getByRole("listitem").filter({ hasText: "Beto" })).toContainText(
      texts.participants.voted,
    );

    await expectNoA11yViolations(ana.page, "room as facilitator");
    await expectNoA11yViolations(beto.page, "room as participant with a vote");

    await Promise.all([ana.close(), beto.close()]);
  });

  test("story form with an invalid link", async ({ page }) => {
    await createRoomAs(page, "Ana");
    await page.getByLabel(texts.story.titleLabel).fill("Login");
    await page.getByLabel(texts.story.linkInputLabel).fill("javascript:alert(1)");
    await page.getByRole("button", { name: texts.story.submit }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expectNoA11yViolations(page, "story form with error");
  });

  test("room that does not exist", async ({ page }) => {
    await page.goto("/r/AAAAAAAAAAAAAAAAAAAAAA");
    await expect(page.getByText(texts.room.notFound)).toBeVisible();
    await expectNoA11yViolations(page, "room not found");
  });

  test("full room", async ({ browser, baseURL }) => {
    if (baseURL === undefined) throw new Error("baseURL is not configured");
    const ana = await createParticipant(browser, "Ana");
    const roomUrl = await createRoomAs(ana.page, "Ana");
    const roomId = new URL(roomUrl).pathname.split("/").at(-1) ?? "";
    const clients = await fillRoom(baseURL, roomId, 30);
    const visitor = await createParticipant(browser, "Extra");

    await visitor.page.goto(roomUrl);
    await expect(visitor.page.getByText(texts.room.full)).toBeVisible();
    await expectNoA11yViolations(visitor.page, "room full");

    for (const client of clients) client.close();
    await Promise.all([ana.close(), visitor.close()]);
  });
});

test.describe("User Story 2 screens", () => {
  for (const [label, cards] of [
    ["revealed without consensus", [3, 5]],
    ["revealed with consensus", [5, 5]],
  ] as const) {
    test(label, async ({ browser }) => {
      const room = await roomWithStory(browser, ["Ana", "Beto"]);
      await voteAll(room, cards);
      await reveal(room);

      for (const person of room.people) {
        await waitForRevealAnimation(person.page);
        await expectNoA11yViolations(person.page, `${label} (${person.name})`);
      }
      await room.close();
    });
  }
});
