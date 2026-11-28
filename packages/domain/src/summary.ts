import type { SummaryView } from "./protocol.js";
import type { Room } from "./room.js";

/**
 * FR-026, FR-027: the settled stories, in registration order, with their final estimate (null
 * for "sem estimativa") and the sum of the numeric estimates. Available at any time.
 */
export function buildSummary(room: Room): SummaryView {
  const items = room.stories
    .filter((story) => story.status === "estimated" || story.status === "skipped")
    .map((story) => ({
      storyId: story.id,
      title: story.title,
      finalEstimate: story.finalEstimate,
    }));
  const total = items.reduce((sum, item) => sum + (item.finalEstimate ?? 0), 0);
  return { items, total };
}

/** FR-029: the summary as plain text, one story per line and the total last (pt-BR). */
export function formatSummaryText(summary: SummaryView): string {
  const lines = summary.items.map(
    (item) =>
      `${item.title}: ${item.finalEstimate === null ? "sem estimativa" : String(item.finalEstimate)}`,
  );
  return [...lines, `Total: ${String(summary.total)}`].join("\n");
}
