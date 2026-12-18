import "dotenv/config";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import { ConfigError, parseConfig } from "./config/env.js";
import {
  closeDatabase,
  connectDatabase,
} from "./shared/database/connection.js";
import { IndexVerificationError } from "./shared/database/indexes.js";

async function main(): Promise<void> {
  const config = parseConfig(process.env);
  const connection = await connectDatabase(config);
  let server: Server;
  try {
    server = await new Promise<Server>((resolve, reject) => {
      const candidate = createApp(config, connection).listen(config.PORT);
      candidate.once("listening", () => resolve(candidate));
      candidate.once("error", reject);
    });
  } catch (error) {
    await closeDatabase();
    throw error;
  }
  let shuttingDown = false;

  function shutdown(): void {
    if (shuttingDown) return;
    shuttingDown = true;
    const deadline = setTimeout(() => {
      server.closeAllConnections();
      process.exitCode = 1;
    }, 10_000);
    const hardDeadline = setTimeout(() => process.exit(1), 15_000);
    server.closeIdleConnections();
    server.close((error) => {
      void finishShutdown(server, deadline, hardDeadline, error);
    });
  }

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

async function finishShutdown(
  server: Server,
  deadline: NodeJS.Timeout,
  hardDeadline: NodeJS.Timeout,
  error?: Error,
): Promise<void> {
  clearTimeout(deadline);
  if (error) process.exitCode = 1;
  try {
    await closeDatabase();
  } catch {
    process.exitCode = 1;
  }
  clearTimeout(hardDeadline);
  server.unref();
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof IndexVerificationError) {
    console.error(error.message);
  } else {
    console.error("Startup failed: database unavailable");
  }
  process.exitCode = 1;
});
