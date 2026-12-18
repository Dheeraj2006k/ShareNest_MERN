import mongoose, { type ClientSession, type Connection } from "mongoose";
import type { AppConfig } from "../../config/env.js";
import { ensureRequiredIndexes } from "./indexes.js";
import { ensureModelIndexes } from "./model-indexes.js";

let activeConnection: Connection | undefined;
let connecting: Promise<Connection> | undefined;

export async function connectDatabase(config: AppConfig): Promise<Connection> {
  if (activeConnection) return activeConnection;
  if (connecting) return connecting;
  connecting = (async () => {
    const connection = mongoose.createConnection(config.MONGODB_URI, {
      dbName: config.MONGODB_DB_NAME,
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5000,
      autoIndex: false,
      bufferCommands: false,
    });
    try {
      await connection.asPromise();
      await ensureRequiredIndexes(connection);
      await ensureModelIndexes(connection);
      await ensureRequiredIndexes(connection);
      activeConnection = connection;
      return connection;
    } catch (error) {
      await connection.close().catch(() => undefined);
      throw error;
    }
  })();
  try {
    return await connecting;
  } finally {
    connecting = undefined;
  }
}

export async function closeDatabase(): Promise<void> {
  const connection = activeConnection;
  activeConnection = undefined;
  await connection?.close();
}

export async function isDatabaseReady(): Promise<boolean> {
  const connection = activeConnection;
  if (!connection || connection.readyState !== 1 || !connection.db)
    return false;
  try {
    await connection.db.admin().command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function withTransaction<T>(
  connection: Connection,
  work: (session: ClientSession) => Promise<T>,
): Promise<T> {
  return connection.transaction(async (session) => work(session));
}
