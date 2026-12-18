import express from "express";
import { randomUUID } from "node:crypto";
import { isDatabaseReady } from "./shared/database/connection.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_request, response, next) => {
    response.setHeader("X-Request-Id", randomUUID());
    next();
  });

  app.get("/api/health/live", (_request, response) => {
    response.json({ data: { status: "ok" } });
  });
  app.get("/api/health/ready", async (_request, response) => {
    if (await isDatabaseReady()) {
      response.json({ data: { status: "ok" } });
      return;
    }
    response.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Service unavailable",
        requestId: response.getHeader("X-Request-Id"),
      },
    });
  });
  return app;
}
