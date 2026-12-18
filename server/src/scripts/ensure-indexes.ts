import "dotenv/config";
import { ConfigError, parseConfig } from "../config/env.js";
import {
  closeDatabase,
  connectDatabase,
} from "../shared/database/connection.js";
import { IndexVerificationError } from "../shared/database/indexes.js";

try {
  await connectDatabase(parseConfig(process.env));
  console.log("Required indexes verified");
} catch (error) {
  if (error instanceof ConfigError || error instanceof IndexVerificationError) {
    console.error(error.message);
  } else {
    console.error("Index verification failed");
  }
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
