import { createDashboardRouter } from "./dashboard-http.js";
import { createNotificationsRouter } from "./notifications/http.js";
import { createReservationsRouter } from "./reservations/http.js";
import { createHash } from "node:crypto";
import { createItemsRouter } from "./items/http.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { type Connection, Types } from "mongoose";
import { z } from "zod";
import type { AppConfig } from "../config/env.js";
import { userModel } from "./users/model.js";
import { communityModel } from "./communities/model.js";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const name = z.string().trim().min(2).max(80);
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(8).refine(v => Buffer.byteLength(v, "utf8") <= 72);
const register = z.strictObject({ name, email, password });
const login = z.strictObject({ email, password: z.string().min(1).refine(v => Buffer.byteLength(v, "utf8") <= 72) });
const profile = z.strictObject({ name: name.optional(), bio: z.string().trim().max(300).optional(), avatarUrl: z.url().refine(v => v.startsWith("https://")).max(2048).optional() }).refine(v => Object.keys(v).length > 0);
const join = z.strictObject({ inviteCode: z.string().min(16).max(256) });
const cookieName = "sharenest_session";
const issuer = "sharenest";
const audience = "sharenest-web";

export function createAuthRouter(config: AppConfig, connection: Connection) {
  const router = Router();
  const users = userModel(connection);
  const communities = communityModel(connection);
  const cookie = { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
  const limiter = (limit: number) => rateLimit({ windowMs: 15 * 60_000, limit, handler: (_req, _res, next) => next(new HttpError(429, "RATE_LIMIT_EXCEEDED", "Too many requests")) });
  const authLimit = limiter(10);
  const inviteLimit = limiter(5);
  function issue(res: Response, id: string) {
    res.cookie(cookieName, jwt.sign({}, config.JWT_SECRET, { algorithm: "HS256", issuer, audience, subject: id, expiresIn: "24h" }), { ...cookie, maxAge: 86400_000 });
  }
  async function current(req: Request) {
    let subject: string;
    try {
      const token: unknown = req.cookies?.[cookieName];
      if (typeof token !== "string") throw new Error();
      const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"], issuer, audience });
      if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.exp !== "number" || !/^[a-f0-9]{24}$/i.test(payload.sub)) throw new Error();
      subject = payload.sub;
    } catch { throw new HttpError(401, "AUTH_REQUIRED", "Authentication required"); }
    const user = await users.findById(subject);
    if (!user) throw new HttpError(401, "AUTH_REQUIRED", "Authentication required");
    return user;
  }
  type User = Awaited<ReturnType<typeof current>>;
  function dto(user: User) {
    return { id: user.id as string, name: user.name, email: user.email, communityId: user.communityId?.toString() ?? null, bio: user.bio ?? "", avatarUrl: user.avatarUrl ?? null };
  }
  async function membership(req: Request) {
    const user = await current(req);
    const community = user.communityId && await communities.findOne({ _id: user.communityId, isActive: true });
    if (!community) throw new HttpError(403, "COMMUNITY_REQUIRED", "Active community membership required");
    return { user, community };
  }
  const communityDto = (c: { _id: Types.ObjectId; name: string; description: string; timezone: string }) => ({ id: c._id.toString(), name: c.name, description: c.description, timezone: c.timezone });
  router.post("/auth/register", authLimit, async (req, res) => {
    const input = register.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      const user = await users.create({ name: input.name, email: input.email, passwordHash });
      issue(res, user.id as string);
      res.status(201).json({ data: dto(user) });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) throw new HttpError(409, "EMAIL_ALREADY_EXISTS", "Email already registered");
      throw error;
    }
  });
  // Generate once per router to reduce account-existence timing differences.
  const dummyHash = bcrypt.hashSync("not-a-real-account-password", 12);
  router.post("/auth/login", authLimit, async (req, res) => {
    const input = login.parse(req.body);
    const user = await users.findOne({ email: input.email }).select("+passwordHash");
    const valid = await bcrypt.compare(input.password, user?.passwordHash ?? dummyHash);
    if (!user || !valid) throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    issue(res, user.id as string);
    res.json({ data: dto(user) });
  });
  router.post("/auth/logout", (_req, res) => { res.clearCookie(cookieName, cookie).status(204).end(); });
  router.get("/auth/me", async (req, res) => { res.json({ data: dto(await current(req)) }); });
  router.get("/users/me", async (req, res) => { res.json({ data: dto(await current(req)) }); });
  router.patch("/users/me", async (req, res) => {
    const user = await current(req);
    const input = profile.parse(req.body);
    const updated = await users.findByIdAndUpdate(user._id, { $set: input }, { new: true, runValidators: true });
    if (!updated) throw new HttpError(401, "AUTH_REQUIRED", "Authentication required");
    res.json({ data: dto(updated) });
  });
  router.post("/communities/join", inviteLimit, async (req, res) => {
    const user = await current(req);
    if (user.communityId) throw new HttpError(409, "ALREADY_IN_COMMUNITY", "Already in a community");
    const input = join.parse(req.body);
    const community = await communities.findOne({ inviteCodeHash: createHash("sha256").update(input.inviteCode).digest("hex"), isActive: true });
    if (!community) throw new HttpError(400, "INVALID_INVITE_CODE", "Invalid invite code");
    const result = await users.updateOne({ _id: user._id, communityId: null }, { $set: { communityId: community._id } });
    if (result.modifiedCount !== 1) throw new HttpError(409, "ALREADY_IN_COMMUNITY", "Already in a community");
    res.json({ data: communityDto(community) });
  });
  router.get("/communities/me", async (req, res) => { res.json({ data: communityDto((await membership(req)).community) }); });
  router.use("/items", createItemsRouter(connection, membership));
  router.use("/reservations", createReservationsRouter(connection, membership));
  router.use("/dashboard", createDashboardRouter(connection, membership));
  router.use("/notifications", createNotificationsRouter(connection, membership));
  return router;
}
