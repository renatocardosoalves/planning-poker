import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { texts } from "../../apps/web/src/i18n/pt-BR";

/** A person in their own browser context, so each one has a separate identity (R5). */
export interface Participant {
  readonly name: string;
  readonly context: BrowserContext;
  readonly page: Page;
  /** Opens the room link and joins with this participant's name. */
  joinRoom(roomUrl: string): Promise<void>;
  close(): Promise<void>;
}

const ROOM_URL = /\/r\/[A-Za-z0-9_-]{22}$/;

export async function createParticipant(browser: Browser, name: string): Promise<Participant> {
  const context = await browser.newContext();
  const page = await context.newPage();
  return {
    name,
    context,
    page,
    async joinRoom(roomUrl) {
      await page.goto(roomUrl);
      await page.getByLabel(texts.room.nameLabel).fill(name);
      await page.getByRole("button", { name: texts.room.join }).click();
      await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    },
    close: () => context.close(),
  };
}

/** Creates a room from the home page as `name` (the facilitator) and returns the room URL. */
export async function createRoomAs(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await page.getByLabel(texts.home.nameLabel).fill(name);
  await page.getByRole("button", { name: texts.home.createRoom }).click();
  await expect(page).toHaveURL(ROOM_URL);
  return page.url();
}

/** The panel of the story being estimated; titles also appear in the story queue. */
export function currentStory(page: Page) {
  return page.getByRole("region", { name: texts.story.currentHeading });
}

/** The connection indicator in the room header (FR-033); its text is the visible state. */
export function connectionIndicator(page: Page) {
  return page.locator("[data-connection]");
}

/** The row of a person in the participant list. */
export function participantRow(page: Page, name: string) {
  return page.locator("[data-participant-id]").filter({ hasText: name });
}
