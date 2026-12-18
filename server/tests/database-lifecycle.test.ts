import { type AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { ConfigError, parseConfig } from "../src/config/env.js";
import {
  closeDatabase,
  connectDatabase,
  isDatabaseReady,
  withTransaction,
} from "../src/shared/database/connection.js";
import { IndexVerificationError } from "../src/shared/database/indexes.js";

describe("M1.1 database lifecycle", () => {
  let replicaSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({
      binary: { version: "8.2.6" },
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
  }, 180_000);

  afterAll(async () => {
    await closeDatabase();
    await replicaSet?.stop();
  });

  function testEnv(): NodeJS.ProcessEnv {
    return {
      NODE_ENV: "test",
      MONGODB_URI: replicaSet.getUri("sharenest_test"),
      MONGODB_DB_NAME: "sharenest_test",
      JWT_SECRET: "t".repeat(32),
      APP_ORIGIN: "http://localhost:5173",
    };
  }

  function testConfig() {
    return parseConfig(testEnv());
  }

  it("rejects missing, mismatched and insecure configuration without echoing values", () => {
    expect(() => parseConfig({})).toThrow(ConfigError);
    expect(() => parseConfig({})).toThrow(/MONGODB_URI/);
    const valid = testEnv();
    expect(() =>
      parseConfig({ ...valid, MONGODB_DB_NAME: "sharenest_prod" }),
    ).toThrow(/MONGODB_DB_NAME/);
    expect(() => parseConfig({ ...valid, JWT_SECRET: "short" })).toThrow(
      /JWT_SECRET/,
    );
    expect(() =>
      parseConfig({ ...valid, APP_ORIGIN: "http://localhost:5173/path" }),
    ).toThrow(/APP_ORIGIN/);
    expect(() =>
      parseConfig({
        ...valid,
        NODE_ENV: "production",
        MONGODB_DB_NAME: "sharenest_prod",
      }),
    ).toThrow(/APP_ORIGIN/);
    expect(() =>
      parseConfig({
        ...valid,
        NODE_ENV: "production",
        MONGODB_DB_NAME: "sharenest_prod",
        APP_ORIGIN: "https://example.com",
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it("creates and verifies required indexes before readiness, runs transactions, then closes", async () => {
    const httpServer = createApp().listen(0);
    const port = (httpServer.address() as AddressInfo).port;
    const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
    try {
      const live = await get("/api/health/live");
      expect(live.status).toBe(200);
      expect(await live.json()).toEqual({ data: { status: "ok" } });
      const before = await get("/api/health/ready");
      expect(before.status).toBe(503);
      const beforeBody = await before.json();
      expect(beforeBody).toMatchObject({
        error: { code: "SERVICE_UNAVAILABLE" },
      });
      expect(beforeBody.error.requestId).toBe(
        before.headers.get("x-request-id"),
      );

      const connection = await connectDatabase(testConfig());
      expect(await connectDatabase(testConfig())).toBe(connection);
      expect(connection.getClient().options.maxPoolSize).toBe(10);
      expect(connection.getClient().options.minPoolSize).toBe(0);
      expect(connection.getClient().options.serverSelectionTimeoutMS).toBe(
        5000,
      );
      const db = connection.db!;
      for (const [collectionName, indexName] of [
        ["users", "uq_user_email"],
        ["communities", "uq_community_invite_hash"],
        ["reservationSlots", "uq_reservation_slot_item_date"],
      ]) {
        const indexes = await db
          .collection(collectionName!)
          .listIndexes()
          .toArray();
        const index = indexes.find((candidate) => candidate.name === indexName);
        expect(index).toMatchObject({ unique: true });
        expect(index?.sparse).toBeUndefined();
        expect(index?.partialFilterExpression).toBeUndefined();
      }
      expect(await isDatabaseReady()).toBe(true);
      const ready = await get("/api/health/ready");
      expect(ready.status).toBe(200);
      expect(await ready.json()).toEqual({ data: { status: "ok" } });

      const events = db.collection("m11Events");
      await withTransaction(connection, async (session) => {
        await events.insertOne({ name: "committed" }, { session });
      });
      await expect(
        withTransaction(connection, async (session) => {
          await events.insertOne({ name: "rolled-back" }, { session });
          throw new Error("abort");
        }),
      ).rejects.toThrow("abort");
      expect(await events.countDocuments({ name: "committed" })).toBe(1);
      expect(await events.countDocuments({ name: "rolled-back" })).toBe(0);

      await closeDatabase();
      expect(await isDatabaseReady()).toBe(false);
      expect((await get("/api/health/ready")).status).toBe(503);
    } finally {
      httpServer.closeAllConnections();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it("fails startup on a conflicting required index", async () => {
    const raw = await mongoose
      .createConnection(replicaSet.getUri("sharenest_test"))
      .asPromise();
    const users = raw.db!.collection("users");
    await users.dropIndex("uq_user_email");
    await users.createIndex({ email: 1 }, { name: "uq_user_email" });
    await raw.close();

    await expect(connectDatabase(testConfig())).rejects.toThrow(
      IndexVerificationError,
    );
    expect(await isDatabaseReady()).toBe(false);
  });
});
