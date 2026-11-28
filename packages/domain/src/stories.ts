import type { ErrorCode, ParticipantId, StoryDetailsView, StoryId } from "./protocol.js";
import { domainError, type DomainError, type Room } from "./room.js";

/**
 * Read-only query behind `story:get` (data-model.md, "Detalhes sob demanda"): the facilitator
 * fetches the description and link of any story, which the light story list leaves out.
 * It never changes the room.
 */
export function getStoryDetails(
  room: Room,
  actorId: ParticipantId,
  storyId: StoryId,
): { readonly ok: true; readonly story: StoryDetailsView } | DomainError {
  const refusal = refuse(room, actorId);
  if (refusal !== null) return domainError(refusal);
  const story = room.stories.find((s) => s.id === storyId);
  if (story === undefined) return domainError("STORY_NOT_FOUND");
  const { id, title, description, link } = story;
  return { ok: true, story: { id, title, description, link } };
}

function refuse(room: Room, actorId: ParticipantId): ErrorCode | null {
  if (room.session === "ended") return "SESSION_ENDED";
  if (room.facilitatorId !== actorId) return "NOT_FACILITATOR";
  return null;
}
