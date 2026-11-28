/**
 * User Story 5 (quickstart V5): a dropped connection comes back with the same name, role and
 * vote, and the indicator goes through "Reconectando…" (and "Desconectado") back to "Conectado".
 *
 * The drop is simulated with context.setOffline(true). The first test checks that this really
 * closes the socket already open: Chromium's offline emulation cuts the WebSocket, the heartbeat
 * (10 s + 5 s, R3) detects it on both sides, so the window.__socket fallback of research R11 is
 * not needed.
 */
import { expect, test } from "@playwright/test";
import { cardLabel, texts } from "../apps/web/src/i18n/pt-BR";
import { connectionIndicator, participantRow } from "./support/fixtures";
import { roomWithStory, voteAll, type EstimationRoom } from "./support/rooms";

/** Detection takes up to 15 s (heartbeat); 20 s leaves room for a slow CI machine. */
const DETECTION_TIMEOUT_MS = 20_000;
/** Detection (≤ 15 s) plus the 30 s "reconnecting" window, counted from the detection (R11). */
const DISCONNECTED_TIMEOUT_MS = 50_000;
/** SC-006: back within 5 s once the network returns. */
const RESTORE_BUDGET_MS = 5_000;

function people(room: EstimationRoom) {
  const [ana, beto] = room.people;
  if (ana === undefined || beto === undefined) throw new Error("missing people");
  return { ana, beto };
}

test("setOffline drops the socket already open (verification step)", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  const { ana, beto } = people(room);
  await expect(participantRow(ana.page, "Beto")).toHaveAttribute("data-connected", "true");

  await beto.context.setOffline(true);

  await expect(participantRow(ana.page, "Beto")).toHaveAttribute("data-connected", "false", {
    timeout: DETECTION_TIMEOUT_MS,
  });
  await room.close();
});

test("a short drop keeps the vote and recovers within 5 s of the network coming back", async ({
  browser,
}) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  const { ana, beto } = people(room);
  await voteAll(room, [3, 5]);
  await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.connected);

  await beto.context.setOffline(true);

  // The indicator uses only the socket state, even with navigator.onLine false.
  await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.reconnecting, {
    timeout: DETECTION_TIMEOUT_MS,
  });
  await expect(participantRow(ana.page, "Beto")).toContainText(texts.participants.disconnected, {
    timeout: DETECTION_TIMEOUT_MS,
  });

  await beto.context.setOffline(false);
  const back = Date.now();
  await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.connected, {
    timeout: RESTORE_BUDGET_MS,
  });
  expect(Date.now() - back).toBeLessThanOrEqual(RESTORE_BUDGET_MS);

  await expect(beto.page.getByRole("radio", { name: cardLabel(5), exact: true })).toBeChecked();
  await expect(participantRow(ana.page, "Beto")).not.toContainText(texts.participants.disconnected);
  await expect(participantRow(ana.page, "Beto")).toContainText(texts.participants.voted);
  await room.close();
});

test("after 30 s of failed attempts the indicator says disconnected, then recovers alone", async ({
  browser,
}) => {
  test.slow();
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  const { beto } = people(room);
  await voteAll(room, [3, 5]);

  await beto.context.setOffline(true);

  await expect(connectionIndicator(beto.page)).toHaveText(
    new RegExp(texts.connection.disconnected),
    { timeout: DISCONNECTED_TIMEOUT_MS },
  );
  await expect(beto.page.getByRole("button", { name: texts.connection.retryNow })).toBeVisible();

  // Still within the 2-minute grace period: the background attempts bring Beto back.
  await beto.context.setOffline(false);
  await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.connected, {
    timeout: RESTORE_BUDGET_MS,
  });
  await expect(beto.page.getByRole("radio", { name: cardLabel(5), exact: true })).toBeChecked();
  await room.close();
});

test("closing the page and reopening the link brings Beto back without typing the name", async ({
  browser,
}) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  const { ana, beto } = people(room);
  await voteAll(room, [3, 5]);

  await beto.page.close();
  const page = await beto.context.newPage();
  await page.goto(room.roomUrl);

  await expect(page.getByLabel(texts.room.nameLabel)).toHaveCount(0);
  await expect(participantRow(page, "Beto")).toContainText(texts.participants.you);
  await expect(page.getByRole("radio", { name: cardLabel(5), exact: true })).toBeChecked();
  await expect(participantRow(ana.page, "Beto")).toHaveCount(1);
  await room.close();
});

test("a round revealed while Beto is offline shows him the result when he is back", async ({
  browser,
}) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"]);
  const { ana, beto } = people(room);
  await voteAll(room, [3, 5]);

  await beto.context.setOffline(true);
  await expect(participantRow(ana.page, "Beto")).toHaveAttribute("data-connected", "false", {
    timeout: DETECTION_TIMEOUT_MS,
  });
  await ana.page.getByRole("button", { name: texts.facilitator.reveal }).click();
  await expect(ana.page.getByRole("region", { name: texts.result.heading })).toBeVisible();

  await beto.context.setOffline(false);
  await expect(connectionIndicator(beto.page)).toHaveText(texts.connection.connected, {
    timeout: RESTORE_BUDGET_MS,
  });
  await expect(beto.page.getByRole("region", { name: texts.result.heading })).toBeVisible();
  await room.close();
});
