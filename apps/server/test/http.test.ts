import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectClient, emitAck, startTestServer, type TestServer } from "./support/server.js";

const INDEX_HTML = "<!doctype html><title>Planning Poker</title>";
const SECRET_FILE = '{"name":"must-not-be-served"}';

let root: string;
let server: TestServer;

beforeAll(() => {
  // root/package.json sits next to root/dist, the directory being served.
  root = mkdtempSync(join(tmpdir(), "planning-poker-http-"));
  mkdirSync(join(root, "dist"));
  writeFileSync(join(root, "dist", "index.html"), INDEX_HTML);
  writeFileSync(join(root, "package.json"), SECRET_FILE);
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

beforeEach(async () => {
  server = await startTestServer({}, { staticDir: join(root, "dist") });
});

afterEach(async () => {
  await server.close();
});

interface Response {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

/** A raw GET that sends the path as written, without the normalization fetch() applies. */
function get(path: string): Promise<Response> {
  const { hostname, port } = new URL(server.url);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname, port, path, method: "GET" }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body });
      });
    });
    req.on("error", reject);
    req.end();
  });
}

function expectSecurityHeaders(headers: IncomingHttpHeaders): void {
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-content-type-options"]).toBe("nosniff");
}

it("answers GET /healthz with 200 and the instance ID", async () => {
  const response = await get("/healthz");

  expect(response.status).toBe(200);
  expect(response.headers["content-type"]).toContain("application/json");
  expect(JSON.parse(response.body)).toEqual({
    status: "ok",
    instanceId: expect.any(String) as string,
  });
});

describe.each(["/", "/r/abc123", "/r/qualquer-coisa?x=1"])("GET %s", (path) => {
  it("serves index.html with the security headers (R14)", async () => {
    const response = await get(path);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toBe(INDEX_HTML);
    expectSecurityHeaders(response.headers);
  });
});

describe.each(["/../package.json", "/%2e%2e/package.json", "/r/..%2f..%2fpackage.json"])(
  "GET %s",
  (path) => {
    it("does not escape the served directory", async () => {
      const response = await get(path);

      expect(response.body).not.toContain("must-not-be-served");
      expectSecurityHeaders(response.headers);
    });
  },
);

it("refuses a Socket.IO payload above 16 KB by closing the connection", async () => {
  const client = await connectClient(server.url);
  const closed = new Promise<string>((resolve) => client.once("disconnect", resolve));

  // The 200-character name limit would reject it too, but only after the payload is parsed.
  void emitAck(client, "room:create", { displayName: "x".repeat(17_000) }).catch(() => undefined);

  expect(await closed).toBe("transport close");
  expect(server.app.registry.size).toBe(0);
  client.close();
});

it("still accepts a payload just below 16 KB", async () => {
  const client = await connectClient(server.url);

  const ack = await emitAck(client, "room:create", { displayName: "x".repeat(15_000) });

  // Parsed and answered by the handler, which rejects the name on its own terms.
  expect(ack.ok).toBe(false);
  expect(client.connected).toBe(true);
  client.close();
});
