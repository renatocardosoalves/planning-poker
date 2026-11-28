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
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import { announcements, cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { expectNoA11yViolations } from "./support/axe";
import {
  connectionIndicator,
  createParticipant,
  createRoomAs,
  currentStory,
} from "./support/fixtures";
import { arrowToCard, expectVisibleFocus, tabTo, voteByKeyboard } from "./support/keyboard";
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

test.describe("User Story 6: keyboard only", () => {
  test("the whole journey without the mouse, with the focus always visible", async ({
    browser,
    baseURL,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "the keyboard journey runs on desktop");
    if (baseURL === undefined) throw new Error("baseURL is not configured");
    test.slow();
    const ana = await createParticipant(browser, "Ana");
    const beto = await createParticipant(browser, "Beto");
    const { page } = ana;
    const roomTitle = (p: Page) => p.getByRole("heading", { level: 1, name: texts.room.title });

    // Create the room: Tab to the name, type it and press Enter.
    await page.goto("/");
    await tabTo(page, page.getByLabel(texts.home.nameLabel));
    await page.keyboard.type("Ana");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/r\/[A-Za-z0-9_-]{22}$/);
    await expect(roomTitle(page)).toBeFocused();

    // A second person joins the same way, from the link.
    await beto.page.goto(page.url());
    await tabTo(beto.page, beto.page.getByLabel(texts.room.nameLabel));
    await beto.page.keyboard.type("Beto");
    await beto.page.keyboard.press("Enter");
    await expect(roomTitle(beto.page)).toBeFocused();
    await expect(page.getByRole("listitem").filter({ hasText: "Beto" })).toBeVisible();

    // Two stories, registered from the form with Enter.
    const form = page.getByRole("form", { name: texts.story.formHeading });
    for (const title of ["Login com e-mail", "Cadastro"]) {
      await tabTo(page, form.getByLabel(texts.story.titleLabel));
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
      await expect(form.getByLabel(texts.story.titleLabel)).toHaveValue("");
    }
    await expect(currentStory(beto.page)).toContainText("Login com e-mail");

    // Choose a card, change it, retract the vote and vote again.
    await voteByKeyboard(beto.page, 5);
    await arrowToCard(beto.page, 8);
    await expect(beto.page.getByRole("radio", { name: cardLabel(8), exact: true })).toBeChecked();
    await tabTo(beto.page, beto.page.getByRole("button", { name: texts.deck.retract }));
    await beto.page.keyboard.press("Enter");
    await expect(beto.page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(beto.page.getByRole("button", { name: texts.deck.retract })).toBeFocused();
    await voteByKeyboard(beto.page, 8);
    await voteByKeyboard(page, 5);
    await expect(page.getByText(texts.facilitator.votedCount(2))).toBeVisible();

    // Reveal, restart the round, vote and reveal again.
    const result = page.getByRole("region", { name: texts.result.heading });
    const revealButton = page.getByRole("button", { name: texts.facilitator.reveal });
    await tabTo(page, revealButton);
    await page.keyboard.press("Enter");
    await expect(result).toBeVisible();
    // Beto's card turned unavailable; the focus moved to the hint that says why.
    await expect(beto.page.getByText(texts.deck.revealedHint)).toBeFocused();
    await tabTo(page, page.getByRole("button", { name: texts.facilitator.reset }));
    await page.keyboard.press("Enter");
    await expect(result).toHaveCount(0);
    await voteByKeyboard(page, 5);
    await voteByKeyboard(beto.page, 5);
    await expect(page.getByText(texts.facilitator.votedCount(2))).toBeVisible();
    await tabTo(page, revealButton);
    await page.keyboard.press("Enter");
    await expect(result).toBeVisible();

    // Record the estimate: the focus starts inside the dialog, with the suggestion checked.
    await tabTo(page, page.getByRole("button", { name: texts.facilitator.finalize }));
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: texts.finalize.heading });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await expect(dialog.getByRole("radio", { name: cardLabel(5), exact: true })).toBeChecked();
    await tabTo(page, dialog.getByRole("button", { name: texts.finalize.submit }));
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);

    // The room moves on to the next story; the focus is back on the facilitator's controls.
    await expect(currentStory(beto.page)).toContainText("Cadastro");
    await expect(revealButton).toBeFocused();
    await expectVisibleFocus(page);

    // End the session: "Cancelar" gets the focus first, Shift+Tab reaches the confirmation.
    await tabTo(page, page.getByRole("button", { name: texts.facilitator.endSession }));
    await page.keyboard.press("Enter");
    const endDialog = page.getByRole("dialog", { name: texts.facilitator.endHeading });
    await expect(
      endDialog.getByRole("button", { name: texts.facilitator.endCancel }),
    ).toBeFocused();
    await tabTo(page, endDialog.getByRole("button", { name: texts.facilitator.endConfirm }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: texts.room.endedHeading })).toBeFocused();

    // Copy the summary.
    await ana.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    const summary = page.getByRole("region", { name: texts.summary.heading });
    await tabTo(page, summary.getByRole("button", { name: texts.summary.copy }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText(texts.summary.copied);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replaceAll("\r\n", "\n")).toContain("Login com e-mail: 5");

    await Promise.all([ana.close(), beto.close()]);
  });
});

test.describe("User Story 6: 360 px", () => {
  /** FR-034: no screen scrolls sideways at 360 px; every screen also passes axe. */
  async function checkScreen(page: Page, label: string): Promise<void> {
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.scroll, `horizontal scrolling on "${label}"`).toBeLessThanOrEqual(
      widths.viewport,
    );
    await expectNoA11yViolations(page, label);
  }

  // The longest texts allowed, with no spaces to break at (R15).
  const LONG_TITLE = "T".repeat(200);
  const LONG_DESCRIPTION = "D".repeat(2_000);
  const LONG_LINK = `https://exemplo.com/${"a".repeat(1_980)}`;
  const LONG_NAME = "N".repeat(30);

  test("the whole journey with no horizontal scrolling", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "the 360 px journey runs on mobile-360");
    test.slow();
    const ana = await createParticipant(browser, "Ana");
    const other = await createParticipant(browser, LONG_NAME);
    const { page } = ana;

    await page.goto("/");
    await checkScreen(page, "home");
    const roomUrl = await createRoomAs(page, "Ana");
    await checkScreen(page, "empty room as facilitator");

    await other.page.goto(roomUrl);
    await expect(other.page.getByLabel(texts.room.nameLabel)).toBeVisible();
    await checkScreen(other.page, "name form");
    await other.joinRoom(roomUrl);

    const form = page.getByRole("form", { name: texts.story.formHeading });
    await form.getByLabel(texts.story.titleLabel).fill(LONG_TITLE);
    await form.getByLabel(texts.story.descriptionLabel).fill(LONG_DESCRIPTION);
    await form.getByLabel(texts.story.linkInputLabel).fill(LONG_LINK);
    await form.getByRole("button", { name: texts.story.submit }).click();
    await form.getByLabel(texts.story.titleLabel).fill(`${LONG_TITLE.slice(1)}2`);
    await form.getByRole("button", { name: texts.story.submit }).click();
    await expect(currentStory(other.page)).toContainText(LONG_TITLE);
    await expect(storyRow(other.page, `${LONG_TITLE.slice(1)}2`)).toBeVisible();
    await checkScreen(page, "voting, facilitator, longest story");
    await checkScreen(other.page, "voting, participant, longest story");

    const room = { roomUrl, people: [ana, other], close: () => Promise.resolve() };
    await voteAll(room, [5, 8]);
    await checkScreen(other.page, "voting with a vote");
    await reveal(room);
    for (const person of room.people) {
      await waitForRevealAnimation(person.page);
      await checkScreen(person.page, `revealed (${person.name.slice(0, 10)})`);
    }

    const dialog = await openFinalizeDialog(room);
    await checkScreen(page, "final-estimate dialog");
    await dialog.getByRole("button", { name: texts.finalize.submit }).click();
    await expect(currentStory(other.page)).toContainText(`${LONG_TITLE.slice(1)}2`);
    await checkScreen(page, "next story, queue with an estimate");

    await page.getByRole("button", { name: texts.room.showSummary }).click();
    await expect(page.getByRole("region", { name: texts.summary.heading })).toBeVisible();
    await checkScreen(page, "partial summary");

    await page.getByRole("button", { name: texts.facilitator.endSession }).click();
    const endDialog = page.getByRole("dialog", { name: texts.facilitator.endHeading });
    await expect(endDialog).toBeVisible();
    await checkScreen(page, "end-session confirmation");
    await endDialog.getByRole("button", { name: texts.facilitator.endConfirm }).click();
    for (const person of room.people) {
      await expect(
        person.page.getByRole("heading", { name: texts.room.endedHeading }),
      ).toBeVisible();
      await checkScreen(person.page, `ended (${person.name.slice(0, 10)})`);
    }

    await Promise.all([ana.close(), other.close()]);
  });
});

test.describe("User Story 6: reduced motion", () => {
  interface FaceWatch {
    readonly rotated: boolean;
    readonly firstSeen: number | null;
    readonly opaqueAt: number | null;
  }

  /**
   * Samples the revealed card faces on every frame from now on: whether any of them ever had a
   * transform (the flip) and how long they took to become fully opaque.
   */
  async function watchCardFaces(page: Page): Promise<void> {
    await page.evaluate(() => {
      const state = {
        rotated: false,
        firstSeen: null as number | null,
        opaqueAt: null as number | null,
      };
      Reflect.set(window, "__faceWatch", state);
      const tick = (now: number): void => {
        const faces = [...document.querySelectorAll("[data-card-face]")];
        if (faces.length > 0) {
          state.firstSeen ??= now;
          for (const face of faces) {
            const { transform } = getComputedStyle(face);
            if (transform !== "none" && !new DOMMatrix(transform).isIdentity) state.rotated = true;
          }
          if (state.opaqueAt === null && faces.every((f) => getComputedStyle(f).opacity === "1")) {
            state.opaqueAt = now;
          }
        }
        if (state.firstSeen === null || now - state.firstSeen < 1_000) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
  }

  async function faceWatch(page: Page): Promise<FaceWatch> {
    await expect
      .poll(() => page.evaluate(() => (Reflect.get(window, "__faceWatch") as FaceWatch).opaqueAt))
      .not.toBeNull();
    // Leave room for a late flip frame to be sampled.
    await page.waitForTimeout(700);
    return page.evaluate(() => Reflect.get(window, "__faceWatch") as FaceWatch);
  }

  test("the reveal has no flip, only a short fade, and passes axe", async ({ browser }) => {
    const room = await roomWithStory(browser, ["Ana", "Beto"]);
    const [ana, beto] = room.people;
    if (ana === undefined || beto === undefined) throw new Error("missing people");
    // Beto prefers reduced motion; Ana's full flip shows that the sampling sees rotations.
    await beto.page.emulateMedia({ reducedMotion: "reduce" });
    await voteAll(room, [5, 8]);
    await watchCardFaces(ana.page);
    await watchCardFaces(beto.page);

    await ana.page.getByRole("button", { name: texts.facilitator.reveal }).click();
    const cards = beto.page.getByRole("region", { name: texts.result.cardsHeading });
    await expect(cards).toContainText("Ana");
    await expect(cards).toContainText(cardLabel(8));

    const full = await faceWatch(ana.page);
    expect(full.rotated, "the flip with no motion preference").toBe(true);
    const reduced = await faceWatch(beto.page);
    expect(reduced.rotated, "a transform with reduced motion").toBe(false);
    if (reduced.firstSeen === null || reduced.opaqueAt === null) throw new Error("no faces seen");
    // FR-038: an opacity change of at most 150 ms (plus a few frames of sampling slack).
    expect(reduced.opaqueAt - reduced.firstSeen).toBeLessThanOrEqual(250);

    await expectNoA11yViolations(beto.page, "revealed room with reduced motion");
    await room.close();
  });
});

test.describe("User Story 6: screen-reader announcements", () => {
  const status = (page: Page) => page.getByRole("status");

  test("announces joins, reveals, consensus and connection changes", async ({ browser }) => {
    test.slow();
    const ana = await createParticipant(browser, "Ana");
    const beto = await createParticipant(browser, "Beto");
    const caio = await createParticipant(browser, "Caio");
    const roomUrl = await createRoomAs(ana.page, "Ana");

    await beto.joinRoom(roomUrl);
    await expect(status(ana.page)).toHaveText("Beto entrou na sala.");
    await caio.joinRoom(roomUrl);
    await expect(status(beto.page)).toHaveText("Caio entrou na sala.");

    await ana.page.getByLabel(texts.story.titleLabel).fill("Login com e-mail");
    await ana.page.getByRole("button", { name: texts.story.submit }).click();
    const room = { roomUrl, people: [ana, beto, caio], close: () => Promise.resolve() };
    for (const person of room.people) {
      await expect(currentStory(person.page)).toContainText("Login com e-mail");
    }

    await voteAll(room, [3, 5, 5]);
    await reveal(room);
    for (const person of room.people) {
      await expect(status(person.page)).toHaveText("Votos revelados. Média 4,3. Sem consenso.");
    }

    await ana.page.getByRole("button", { name: texts.facilitator.reset }).click();
    for (const person of room.people) {
      await expect(
        person.page.getByRole("radio", { name: cardLabel(8), exact: true }),
      ).toBeEnabled();
    }
    await voteAll(room, [8, 8, 8]);
    await reveal(room);
    for (const person of room.people) {
      await expect(status(person.page)).toHaveText("Votos revelados. Média 8,0. Consenso em 8.");
    }

    // Same way to drop the connection as e2e/reconnect.spec.ts; detection takes up to 15 s.
    await beto.context.setOffline(true);
    await expect(status(beto.page)).toHaveText(announcements.connection("reconnecting"), {
      timeout: 20_000,
    });
    await beto.context.setOffline(false);
    await expect(status(beto.page)).toHaveText(announcements.connection("connected"), {
      timeout: 10_000,
    });

    await Promise.all([ana.close(), beto.close(), caio.close()]);
  });
});
