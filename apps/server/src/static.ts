import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import sirv from "sirv";

/** Sent on every HTTP response (R14). */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; " +
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  // Story links must not reveal the room URL to the target site (FR-008).
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export type RequestHandler = (request: IncomingMessage, response: ServerResponse) => void;

/**
 * Serves the built front end (apps/web/dist) with an SPA fallback to index.html, plus
 * GET /healthz for the hosting health check. Socket.IO handles /socket.io before this runs.
 */
export function createStaticHandler(options: {
  readonly distDir: string;
  readonly instanceId: string;
}): RequestHandler {
  const serveFiles = existsSync(options.distDir)
    ? sirv(options.distDir, { single: true, etag: true })
    : undefined;

  return (request, response) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      response.setHeader(name, value);
    }

    if (request.url === "/healthz") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok", instanceId: options.instanceId }));
      return;
    }

    const notFound = (): void => {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
    };

    if (serveFiles === undefined) {
      notFound();
      return;
    }
    serveFiles(request, response, notFound);
  };
}
