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
import { expect, test, type WebSocketRoute } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { expectNoA11yViolations } from "./support/axe";
import { connectionIndicator, createParticipant, createRoomAs } from "./support/fixtures";
import {
  addStories,
  openFinalizeDialog,
  reveal,
  roomWithStory,
  storyRow,
  voteAll,
  waitForRevealAnimation,
} from "./support/rooms";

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

test.describe("User Story 3 screens", () => {
  for (const [label, cards] of [
    ["final-estimate dialog with a suggestion", [5, 8]],
    ["final-estimate dialog without a suggestion", ["?", "☕"]],
  ] as const) {
    test(label, async ({ browser }) => {
      const room = await roomWithStory(browser, ["Ana", "Beto"]);
      await voteAll(room, cards);
      await reveal(room);
      const [ana] = room.people;
      if (ana === undefined) throw new Error("missing Ana");
      await waitForRevealAnimation(ana.page);
      await openFinalizeDialog(room);
      await expectNoA11yViolations(ana.page, label);
      await room.close();
    });
  }

  test("story queue with every status, and the edit form", async ({ browser }) => {
    const room = await roomWithStory(browser, ["Ana", "Beto"], "História 1");
    const [ana, beto] = room.people;
    if (ana === undefined || beto === undefined) throw new Error("missing people");
    await addStories(room, ["História 2", "História 3", "História 4"]);
    await voteAll(room, [5, 5]);
    await reveal(room);
    const dialog = await openFinalizeDialog(room);
    await dialog.getByRole("button", { name: texts.finalize.submit }).click();
    await ana.page.getByRole("button", { name: texts.facilitator.skip }).click();
    await expect(storyRow(beto.page, "História 2")).toContainText(texts.queue.skipped);

    await expectNoA11yViolations(ana.page, "story queue as facilitator");
    await expectNoA11yViolations(beto.page, "story queue as participant");

    await ana.page.getByRole("button", { name: texts.queue.editLabel("História 4") }).click();
    await expect(ana.page.getByRole("form", { name: texts.story.editHeading })).toBeVisible();
    await expectNoA11yViolations(ana.page, "story form in edit mode");
    await room.close();
  });
});

test.describe("User Story 4 screens", () => {
  test("partial summary, end confirmation and the ended room seen by a visitor", async ({
    browser,
  }) => {
    const room = await roomWithStory(browser, ["Ana", "Beto"], "Login");
    const [ana] = room.people;
    if (ana === undefined) throw new Error("missing Ana");
    await addStories(room, ["Cadastro"]);
    await voteAll(room, [5, 8]);
    await reveal(room);
    const finalize = await openFinalizeDialog(room);
    await finalize.getByRole("button", { name: texts.finalize.submit }).click();
    await ana.page.getByRole("button", { name: texts.facilitator.skip }).click();

    await ana.page.getByRole("button", { name: texts.room.showSummary }).click();
    await expect(ana.page.getByRole("region", { name: texts.summary.heading })).toBeVisible();
    await expectNoA11yViolations(ana.page, "partial summary");

    await ana.page.getByRole("button", { name: texts.facilitator.endSession }).click();
    const dialog = ana.page.getByRole("dialog", { name: texts.facilitator.endHeading });
    await expect(dialog).toBeVisible();
    await expectNoA11yViolations(ana.page, "end-session confirmation");
    await dialog.getByRole("button", { name: texts.facilitator.endConfirm }).click();
    await expect(ana.page.getByRole("heading", { name: texts.room.endedHeading })).toBeVisible();

    const visitor = await createParticipant(browser, "Caio");
    await visitor.page.goto(room.roomUrl);
    await expect(
      visitor.page.getByRole("heading", { name: texts.room.endedHeading }),
    ).toBeVisible();
    await expectNoA11yViolations(visitor.page, "ended room as a visitor");

    await Promise.all([room.close(), visitor.close()]);
  });
});

test.describe("User Story 5 screens", () => {
  /** Same timeouts as e2e/reconnect.spec.ts: detection ≤ 15 s, then the 30 s window (R11). */
  const DETECTION_TIMEOUT_MS = 20_000;
  const DISCONNECTED_TIMEOUT_MS = 50_000;

  test("connection indicator while reconnecting", async ({ browser }) => {
    const room = await roomWithStory(browser, ["Ana", "Beto"]);
    const [, beto] = room.people;
    if (beto === undefined) throw new Error("missing Beto");

    // Same way to drop the connection as e2e/reconnect.spec.ts.
    await beto.context.setOffline(true);
    await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.reconnecting, {
      timeout: DETECTION_TIMEOUT_MS,
    });
    await expectNoA11yViolations(beto.page, "indicator: reconnecting");

    await beto.context.setOffline(false);
    await room.close();
  });

  test("connection indicator when disconnected, with the retry button", async ({ browser }) => {
    test.slow();
    const room = await roomWithStory(browser, ["Ana", "Beto"]);
    const [, beto] = room.people;
    if (beto === undefined) throw new Error("missing Beto");

    await beto.context.setOffline(true);
    await expect(beto.page.getByRole("button", { name: texts.connection.retryNow })).toBeVisible({
      timeout: DISCONNECTED_TIMEOUT_MS,
    });
    await expect(connectionIndicator(beto.page)).toContainText(texts.connection.disconnected);
    await expectNoA11yViolations(beto.page, "indicator: disconnected");

    await beto.context.setOffline(false);
    await room.close();
  });

  test("expired room message", async ({ page }) => {
    // A real expiration takes 12 hours without activity. The server's side is covered by
    // apps/server/test/expiration.test.ts; here the room:expired packet is delivered to the
    // page through a routed WebSocket that otherwise forwards every frame both ways.
    let route: WebSocketRoute | undefined;
    let upgraded = false;
    await page.routeWebSocket(/\/socket\.io\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((message) => {
        // Engine.IO "5" ends the upgrade from long-polling to this WebSocket.
        if (message === "5") upgraded = true;
        server.send(message);
      });
      route = ws;
    });
    await createRoomAs(page, "Ana");
    await expect(connectionIndicator(page)).toHaveText(texts.connection.connected);
    await expect.poll(() => upgraded).toBe(true);

    route?.send('42["room:expired"]');

    await expect(page.getByText(texts.room.expired)).toBeVisible();
    await expect(page.getByRole("link", { name: texts.room.createNewRoom })).toBeVisible();
    await expectNoA11yViolations(page, "expired room");
  });
});
