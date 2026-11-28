import { expect, type Locator, type Page } from "@playwright/test";
import { DECK, type Card } from "@planning-poker/domain";
import { cardLabel, texts } from "../../apps/web/src/i18n/pt-BR";

/** The focused element and whether its focus ring can be seen (FR-035). */
async function focusRing(
  page: Page,
): Promise<{ readonly target: string; readonly visible: boolean }> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) return { target: "body", visible: false };
    // Cards are native radios with opacity 0: the label right after each one draws the ring.
    const ring =
      active instanceof HTMLInputElement && active.type === "radio"
        ? (active.nextElementSibling ?? active)
        : active;
    const style = getComputedStyle(ring);
    const name = active.getAttribute("aria-label") ?? active.textContent.trim();
    return {
      target: `${active.tagName.toLowerCase()} "${name.slice(0, 40)}"`,
      visible: style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 2,
    };
  });
}

/** Fails unless some element has the focus and draws a visible outline around it. */
export async function expectVisibleFocus(page: Page): Promise<void> {
  const ring = await focusRing(page);
  expect(ring.visible, `visible focus ring on ${ring.target}`).toBe(true);
}

/** True when `target`, or an element inside it (such as a card of a group), has the focus. */
function isFocused(target: Locator): Promise<boolean> {
  return target.evaluate((element) => element.contains(document.activeElement));
}

/**
 * Moves the focus with Tab, or Shift+Tab when the target comes before the focused element,
 * until `target` has it, checking after every key press that the focus can be seen.
 */
export async function tabTo(page: Page, target: Locator, maxPresses = 80): Promise<void> {
  if (await isFocused(target)) return;
  const backwards = await target.evaluate((element) => {
    const active = document.activeElement;
    if (active === null || active === document.body) return false;
    return (active.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
  });
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
    await expectVisibleFocus(page);
    if (await isFocused(target)) return;
  }
  throw new Error(`the target never got the focus after ${String(maxPresses)} key presses`);
}

/** In the focused card group, the arrows move to `card`, checking each card on the way. */
export async function arrowToCard(page: Page, card: Card): Promise<void> {
  const to = DECK.indexOf(card);
  for (let i = 0; i <= DECK.length; i++) {
    const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    const from = DECK.findIndex((c) => cardLabel(c) === focused);
    if (from === -1) throw new Error("the focus is not on a card");
    if (from === to) return;
    await page.keyboard.press(from < to ? "ArrowRight" : "ArrowLeft");
    await expectVisibleFocus(page);
  }
  throw new Error(`the arrows never reached ${cardLabel(card)}`);
}

/**
 * Tab into the deck, Space on the card that gets the focus (the checked one, or the first or
 * last card of the group), then the arrows to `card` (FR-011, R19).
 */
export async function voteByKeyboard(page: Page, card: Card): Promise<void> {
  const deck = page.getByRole("group", { name: texts.deck.legend });
  await tabTo(page, deck);
  // After a reveal the focus may sit on the deck's hint, right before the cards.
  const onCard = () =>
    page.evaluate(
      () =>
        document.activeElement instanceof HTMLInputElement &&
        document.activeElement.type === "radio",
    );
  if (!(await onCard())) {
    await page.keyboard.press("Tab");
    await expectVisibleFocus(page);
    expect(await onCard(), "Tab from the deck's hint reaches a card").toBe(true);
  }
  await page.keyboard.press("Space");
  await arrowToCard(page, card);
  await expect(deck.getByRole("radio", { name: cardLabel(card), exact: true })).toBeChecked();
}
