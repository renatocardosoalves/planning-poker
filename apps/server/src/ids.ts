import { randomBytes, randomUUID } from "node:crypto";
import type { IdentityToken, RoomId } from "@planning-poker/domain";

/** Identifier generation, injected so the domain receives ready-made IDs (R4). */
export interface IdGenerator {
  /** 128 bits, 22 base64url characters: the room link is a secret (FR-002). */
  roomId(): RoomId;
  /** 256 bits, 43 base64url characters: the per-room identity secret (R5). */
  token(): IdentityToken;
  /** Internal participant and story IDs; not secrets, so a UUID v4 suffices. */
  uuid(): string;
}

export const cryptoIds: IdGenerator = {
  roomId: () => randomBytes(16).toString("base64url"),
  token: () => randomBytes(32).toString("base64url"),
  uuid: () => randomUUID(),
};
