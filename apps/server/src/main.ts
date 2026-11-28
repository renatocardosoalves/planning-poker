import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { intervalScheduler, systemClock } from "./clock.js";
import { loadConfig } from "./config.js";
import { cryptoIds } from "./ids.js";
import { createLogger } from "./logger.js";

const config = loadConfig(process.env);
const logger = createLogger({ clock: systemClock });

const app = createApp({
  clock: systemClock,
  scheduler: intervalScheduler,
  ids: cryptoIds,
  logger,
  config,
  // Same path from src/ (tsx in development) and from dist/ (production build).
  staticDir: fileURLToPath(new URL("../../web/dist", import.meta.url)),
});

app.httpServer.listen(config.port, () => {
  logger.info("server_started", { counts: { port: config.port } });
});

function shutdown(): void {
  logger.info("server_stopping");
  void app.close().then(() => {
    process.exit(0);
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
