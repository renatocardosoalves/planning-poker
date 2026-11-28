/**
 * Summary and end of the session (User Story 4, quickstart V4, FR-026 to FR-029): a partial
 * summary at any time, an irreversible end with confirmation, a read-only room for everyone
 * and a plain-text copy.
 */
import { expect, test, type Page } from "@playwright/test";
import { texts } from "../apps/web/src/i18n/pt-BR";
import { createParticipant } from "./support/fixtures";
import {
  addStories,
  openFinalizeDialog,
  reveal,
  roomWithStory,
  voteAll,
  type EstimationRoom,
} from "./support/rooms";

/** Votes 5 for everyone, reveals and records the suggested 5. */
async function estimateInFive(room: EstimationRoom): Promise<void> {
  await voteAll(
    room,
    room.people.map(() => 5),
  );
  await reveal(room);
  const dialog = await openFinalizeDialog(room);
  await dialog.getByRole("button", { name: texts.finalize.submit }).click();
  await expect(dialog).toHaveCount(0);
}

function summaryOf(page: Page) {
  return page.getByRole("region", { name: texts.summary.heading });
}

/** Rows of the summary table, as [title, estimate] pairs, the total row last. */
function summaryRows(page: Page): Promise<string[][]> {
  return summaryOf(page)
    .locator("tbody tr, tfoot tr")
    .evaluateAll((rows) =>
      rows.map((row) => [...row.children].map((cell) => cell.textContent.trim())),
    );
}

const EXPECTED_ROWS = [
  ["Login", "5"],
  ["Cadastro", "5"],
  [texts.summary.total, "10"],
];

test("shows the partial summary, ends the session for everyone and copies the summary", async ({
  browser,
  baseURL,
}) => {
  const room = await roomWithStory(browser, ["Ana", "Beto"], "Login");
  const [ana, beto] = room.people;
  if (ana === undefined || beto === undefined) throw new Error("missing people");
  await addStories(room, ["Cadastro"]);
  await estimateInFive(room);
  await estimateInFive(room);

  // Partial summary during the session (FR-027).
  const toggle = beto.page.getByRole("button", { name: texts.room.showSummary });
  await toggle.click();
  await expect(beto.page.getByRole("button", { name: texts.room.hideSummary })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  expect(await summaryRows(beto.page)).toEqual(EXPECTED_ROWS);

  // Ending asks for confirmation; "Cancelar" keeps the session going.
  await ana.page.getByRole("button", { name: texts.facilitator.endSession }).click();
  let dialog = ana.page.getByRole("dialog", { name: texts.facilitator.endHeading });
  await expect(dialog).toContainText(texts.facilitator.endWarning);
  await expect(dialog.getByRole("button", { name: texts.facilitator.endCancel })).toBeFocused();
  await dialog.getByRole("button", { name: texts.facilitator.endCancel }).click();
  await expect(dialog).toHaveCount(0);
  await expect(beto.page.getByRole("heading", { name: texts.room.endedHeading })).toHaveCount(0);

  await ana.page.getByRole("button", { name: texts.facilitator.endSession }).click();
  dialog = ana.page.getByRole("dialog", { name: texts.facilitator.endHeading });
  await dialog.getByRole("button", { name: texts.facilitator.endConfirm }).click();

  // Read-only for everyone: only the summary is left (FR-028, FR-028a).
  for (const person of room.people) {
    const { page } = person;
    await expect(page.getByRole("heading", { name: texts.room.endedHeading })).toBeVisible();
    expect(await summaryRows(page)).toEqual(EXPECTED_ROWS);
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByRole("button", { name: texts.facilitator.endSession })).toHaveCount(0);
    await expect(page.getByRole("button", { name: texts.facilitator.reset })).toHaveCount(0);
    await expect(page.getByRole("form")).toHaveCount(0);
  }

  // Plain-text copy, one line per story and the total (FR-029).
  if (baseURL === undefined) throw new Error("baseURL is not configured");
  await beto.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await summaryOf(beto.page).getByRole("button", { name: texts.summary.copy }).click();
  await expect(beto.page.getByRole("status")).toHaveText(texts.summary.copied);
  // The Windows clipboard turns "\n" into "\r\n"; the text itself uses "\n".
  const copied = await beto.page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replaceAll("\r\n", "\n")).toBe("Login: 5\nCadastro: 5\nTotal: 10");

  // Someone new opens the link and reads the summary without giving a name.
  const visitor = await createParticipant(browser, "Caio");
  await visitor.page.goto(room.roomUrl);
  await expect(visitor.page.getByRole("heading", { name: texts.room.endedHeading })).toBeVisible();
  await expect(visitor.page.getByLabel(texts.room.nameLabel)).toHaveCount(0);
  expect(await summaryRows(visitor.page)).toEqual(EXPECTED_ROWS);

  await Promise.all([room.close(), visitor.close()]);
});

test("offers ending the session when no story is pending", async ({ browser }) => {
  const room = await roomWithStory(browser, ["Ana"], "Login");
  const [ana] = room.people;
  if (ana === undefined) throw new Error("missing Ana");
  await ana.page.getByRole("button", { name: texts.facilitator.skip }).click();
  await expect(ana.page.getByText(texts.room.newStoryHint)).toBeVisible();

  await ana.page.getByRole("button", { name: texts.facilitator.endSession }).click();
  await ana.page
    .getByRole("dialog", { name: texts.facilitator.endHeading })
    .getByRole("button", { name: texts.facilitator.endConfirm })
    .click();
  await expect(ana.page.getByRole("heading", { name: texts.room.endedHeading })).toBeVisible();
  expect(await summaryRows(ana.page)).toEqual([
    ["Login", texts.summary.noEstimate],
    [texts.summary.total, "0"],
  ]);
  await room.close();
});
