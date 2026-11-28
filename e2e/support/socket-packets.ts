import type { Page } from "@playwright/test";

/** A Socket.IO EVENT packet received by the page: `42["name", payload]` on the wire. */
export interface ReceivedPacket {
  readonly event: string;
  readonly payload: unknown;
}

/**
 * Decodes Engine.IO/Socket.IO text frames. Long-polling bodies may hold several packets
 * separated by the record separator (U+001E).
 */
function decode(body: string): ReceivedPacket[] {
  return body.split("\u001e").flatMap((packet) => {
    if (!packet.startsWith("42")) return [];
    const parsed: unknown = JSON.parse(packet.slice(2));
    if (!Array.isArray(parsed) || typeof parsed[0] !== "string") return [];
    return [{ event: parsed[0], payload: parsed[1] as unknown }];
  });
}

/**
 * Records every Socket.IO event the page receives, through both transports: WebSocket frames
 * and HTTP long-polling responses (the client starts on polling before upgrading).
 */
export function recordSocketPackets(page: Page): ReceivedPacket[] {
  const packets: ReceivedPacket[] = [];
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload === "string") packets.push(...decode(payload));
    });
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.includes("/socket.io/") || !url.includes("transport=polling")) return;
    if (response.request().method() !== "GET") return;
    void response
      .text()
      .then((body) => {
        packets.push(...decode(body));
      })
      .catch(() => undefined);
  });
  return packets;
}
