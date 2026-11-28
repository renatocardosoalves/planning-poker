/**
 * Projection of a room for one viewer (data-model.md, "Visão filtrada"). This is the only way
 * state leaves the server, so vote secrecy holds by construction (FR-013, Principle III):
 * while voting, a view carries who voted, and the only vote value in it is the viewer's own.
 */
import type {
  CurrentStoryView,
  MeView,
  ParticipantId,
  ParticipantView,
  RoomView,
  RoundView,
  StoryView,
} from "./protocol.js";
import type { Room, Round } from "./room.js";

function participantViews(room: Room): ParticipantView[] {
  const votes = room.round?.status === "voting" ? room.round.votes : undefined;
  return [...room.participants]
    .sort((a, b) => a.joinSeq - b.joinSeq)
    .map((participant) => ({
      id: participant.id,
      displayName: participant.displayName,
      isFacilitator: participant.id === room.facilitatorId,
      connected: participant.connectionCount > 0,
      hasVoted: votes?.has(participant.id) ?? false,
    }));
}

function meView(room: Room, viewerId: ParticipantId | null): MeView | null {
  if (viewerId === null || !room.participants.some((p) => p.id === viewerId)) return null;
  const vote = room.round?.status === "voting" ? (room.round.votes.get(viewerId) ?? null) : null;
  return { participantId: viewerId, isFacilitator: viewerId === room.facilitatorId, vote };
}

/** Light list: description and link stay out to keep the snapshot small (R2, R15). */
function storyViews(room: Room): StoryView[] {
  return room.stories.map(({ id, title, status, finalEstimate }) => ({
    id,
    title,
    status,
    finalEstimate,
  }));
}

function currentStoryView(room: Room): CurrentStoryView | null {
  const story = room.stories.find((s) => s.id === room.currentStoryId);
  if (story === undefined) return null;
  return { id: story.id, title: story.title, description: story.description, link: story.link };
}

function roundView(round: Round | null): RoundView | null {
  if (round === null) return null;
  if (round.status === "voting") {
    return { status: "voting", number: round.number, votedCount: round.votes.size };
  }
  if (round.revealed === null) throw new Error("A revealed round must carry its result");
  // Identical for every viewer (FR-021): the votes and the server-side result.
  return {
    status: "revealed",
    number: round.number,
    votes: round.revealed.votes.map((vote) => ({ ...vote })),
    result: round.revealed.result,
  };
}

/** `viewerId` is null for read-only visitors of an ended session. */
export function toRoomView(room: Room, viewerId: ParticipantId | null): RoomView {
  return {
    roomId: room.id,
    version: room.version,
    session: room.session,
    me: meView(room, viewerId),
    participants: participantViews(room),
    facilitatorId: room.facilitatorId,
    stories: storyViews(room),
    currentStory: currentStoryView(room),
    round: roundView(room.round),
    // The summary arrives with User Story 4 (T098).
    summary: { items: [], total: 0 },
  };
}
