import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets a developer run the suite when port 3000 is taken locally; CI uses 3000.
const PORT = Number(process.env["E2E_PORT"] ?? "3000");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-360",
      use: {
        browserName: "chromium",
        viewport: { width: 360, height: 800 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: "npm start",
    url: `http://localhost:${String(PORT)}/healthz`,
    reuseExistingServer: !process.env["CI"],
    env: {
      PORT: String(PORT),
      // The suite creates dozens of rooms from 127.0.0.1 within a minute; production keeps 10.
      ROOM_CREATE_PER_MINUTE_PER_IP: "10000",
    },
  },
});
