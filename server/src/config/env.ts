import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    MONGODB_URI: z
      .string()
      .min(1)
      .refine((uri) => /^mongodb(?:\+srv)?:\/\//.test(uri)),
    MONGODB_DB_NAME: z.enum([
      "sharenest_dev",
      "sharenest_test",
      "sharenest_prod",
    ]),
    JWT_SECRET: z
      .string()
      .refine((secret) => Buffer.byteLength(secret, "utf8") >= 32),
    APP_ORIGIN: z.url().refine((origin) => {
      const url = new URL(origin);
      return (
        ["http:", "https:"].includes(url.protocol) && url.origin === origin
      );
    }),
  })
  .refine(
    (env) =>
      env.MONGODB_DB_NAME ===
      `sharenest_${env.NODE_ENV === "development" ? "dev" : env.NODE_ENV === "production" ? "prod" : "test"}`,
    { path: ["MONGODB_DB_NAME"] },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== "production" || env.APP_ORIGIN.startsWith("https://"),
    {
      path: ["APP_ORIGIN"],
    },
  )
  .refine(
    (env) =>
      env.NODE_ENV !== "production" ||
      env.MONGODB_URI.startsWith("mongodb+srv://") ||
      /[?&](?:tls|ssl)=true(?:&|$)/i.test(env.MONGODB_URI),
    {
      path: ["MONGODB_URI"],
    },
  );

export type AppConfig = z.infer<typeof envSchema>;

export class ConfigError extends Error {}

export function parseConfig(env: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new ConfigError(
      `Invalid environment configuration: ${fields.join(", ")}`,
    );
  }
  return result.data;
}
