import "dotenv/config";
import { parseConfig } from "../config/env.js";
import { closeDatabase, connectDatabase } from "../shared/database/connection.js";
import { seedDemo } from "./seed-data.js";

try {
  const config = parseConfig(process.env);
  if (config.NODE_ENV === "production") throw new Error("Demo seed is disabled in production");
  const inviteCode = process.env.SEED_COMMUNITY_INVITE_CODE;
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!inviteCode || !password) throw new Error("Demo seed variables are missing");
  const connection = await connectDatabase(config);
  await seedDemo(connection, { inviteCode, password });
  console.log("Synthetic demo seed complete");
} catch {
  console.error("Synthetic demo seed failed; verify configuration and database state");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
