import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { join } from "node:path";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import type { Connection } from "mongoose";
import type { AppConfig } from "./config/env.js";
import { createAuthRouter, HttpError } from "./modules/auth-http.js";
import express from "express";
import { randomUUID } from "node:crypto";
import { isDatabaseReady } from "./shared/database/connection.js";

export function createApp(config?: AppConfig, connection?: Connection) {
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
  if (config && connection) {
    app.use(helmet({ contentSecurityPolicy: { directives: { imgSrc: ["'self'", "data:", "https:"] } } }));
    app.use(rateLimit({ windowMs: 60_000, limit: 120, handler: (_req, _res, next) => next(new HttpError(429, "RATE_LIMIT_EXCEEDED", "Too many requests")) }));
    app.use(cookieParser());
    app.use("/api/v1", (req, _res, next) => {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("Origin") !== config.APP_ORIGIN) {
        next(new HttpError(403, "FORBIDDEN", "Untrusted request origin")); return;
      }
      if ((req.headers["content-length"] && req.headers["content-length"] !== "0" || req.headers["transfer-encoding"]) && !req.is("application/json")) {
        next(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "JSON required")); return;
      }
      next();
    }, express.json({ limit: "64kb" }), createAuthRouter(config, connection));
  }
  app.use("/api", (_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "Resource not found")));
  const clientDir = fileURLToPath(new URL("../../client/dist/", import.meta.url));
  if (existsSync(join(clientDir, "index.html"))) {
    app.use(express.static(clientDir));
    app.get("/{*path}", (_req, res) => { res.sendFile(join(clientDir, "index.html")); });
  }
  const handleError: express.ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    void _next;
    const requestId = res.getHeader("X-Request-Id");
    if (error instanceof ZodError) {
      res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid input", requestId, details: error.issues.map(issue => ({ field: issue.path.join("."), message: issue.message })) } }); return;
    }
    if (error instanceof HttpError) { res.status(error.status).json({ error: { code: error.code, message: error.message, requestId } }); return; }
    const status = typeof error === "object" && error !== null && "status" in error ? error.status : 500;
    if (status === 400 || status === 413) { res.status(status).json({ error: { code: status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR", message: "Invalid request body", requestId } }); return; }
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Unexpected error", requestId } });
  };
  app.use(handleError);
  return app;
}
