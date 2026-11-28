import { expect, type Browser, type Page } from "@playwright/test";
import type { Card } from "@planning-poker/domain";
import { cardLabel, texts } from "../../apps/web/src/i18n/pt-BR";
import { createParticipant, createRoomAs, type Participant } from "./fixtures";

export interface EstimationRoom {
  readonly roomUrl: string;
  /** people[0] is the facilitator. */
  readonly people: readonly Participant[];
  close(): Promise<void>;
}

/** A room with `names.length` people (the first one facilitates) and one current story. */
export async function roomWithStory(
  browser: Browser,
  names: readonly string[],
  title = "Login com e-mail",
): Promise<EstimationRoom> {
  const people = await Promise.all(names.map((name) => createParticipant(browser, name)));
  const [facilitator, ...others] = people;
  if (facilitator === undefined) throw new Error("a room needs at least one person");
  const roomUrl = await createRoomAs(facilitator.page, facilitator.name);
  for (const person of others) await person.joinRoom(roomUrl);

  await facilitator.page.getByLabel(texts.story.titleLabel).fill(title);
  await facilitator.page.getByRole("button", { name: texts.story.submit }).click();
  for (const person of people) {
    await expect(person.page.getByText(title, { exact: true })).toBeVisible();
  }
  return {
    roomUrl,
    people,
    close: async () => {
      await Promise.all(people.map((person) => person.close()));
    },
  };
}

/** Each person votes the card at the same index; waits until the facilitator sees every vote. */
export async function voteAll(room: EstimationRoom, cards: readonly Card[]): Promise<void> {
  for (const [i, card] of cards.entries()) {
    const person = room.people[i];
    if (person === undefined) throw new Error(`nobody to vote ${String(card)}`);
    const radio = person.page.getByRole("radio", { name: cardLabel(card) });
    await radio.click();
    await expect(radio).toBeChecked();
  }
  const facilitator = room.people[0];
  if (facilitator === undefined) throw new Error("missing facilitator");
  await expect(
    facilitator.page.getByText(texts.facilitator.votedCount(cards.length)),
  ).toBeVisible();
}

export async function reveal(room: EstimationRoom): Promise<void> {
  const facilitator = room.people[0];
  if (facilitator === undefined) throw new Error("missing facilitator");
  await facilitator.page.getByRole("button", { name: texts.facilitator.reveal }).click();
  for (const person of room.people) {
    await expect(person.page.getByRole("region", { name: texts.result.heading })).toBeVisible();
  }
}

/** Rows of the distribution table, as [card, "n votos"] pairs. */
export function distributionRows(page: Page): Promise<string[][]> {
  return page
    .getByRole("table", { name: texts.result.distributionCaption })
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => [...row.children].map((cell) => cell.textContent.trim())),
    );
}

/** Waits until the flip of the revealed cards has finished (no transform left on any face). */
export async function waitForRevealAnimation(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.locator("[data-card-face]").evaluateAll((faces) =>
        faces.every((face) => {
          const { transform, opacity } = getComputedStyle(face);
          const identity =
            transform === "none" ||
            transform === "matrix(1, 0, 0, 1, 0, 0)" ||
            transform === "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)";
          return identity && opacity === "1";
        }),
      ),
    )
    .toBe(true);
}
