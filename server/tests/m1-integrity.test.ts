import { DateTime } from "luxon";
import { Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { parseConfig } from "../src/config/env.js";
import { communityModel } from "../src/modules/communities/model.js";
import { isAllowedItemImageUrl, itemModel } from "../src/modules/items/model.js";
import { dateRange, communityToday, isCalendarDate, isOverdue } from "../src/modules/reservations/domain/dates.js";
import { canTransition } from "../src/modules/reservations/domain/state.js";
import { reservationModel, slotModel } from "../src/modules/reservations/model.js";
import { userModel } from "../src/modules/users/model.js";
import { seedDemo } from "../src/scripts/seed-data.js";
import { closeDatabase, connectDatabase } from "../src/shared/database/connection.js";

describe("M1 domain and database integrity", () => {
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

  it("enforces real local dates, inclusive ranges and the transition table", () => {
    expect(isAllowedItemImageUrl("/images/items/cordless-drill.webp")).toBe(true);
    expect(isAllowedItemImageUrl("https://example.test/drill.webp")).toBe(true);
    expect(isAllowedItemImageUrl("http://example.test/drill.webp")).toBe(false);
    expect(isAllowedItemImageUrl("/images/items/../private.webp")).toBe(false);
    expect(isAllowedItemImageUrl("/images/items/drill.svg")).toBe(false);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2027-02-29")).toBe(false);
    expect(communityToday("Asia/Kolkata", DateTime.fromISO("2026-12-18T20:00:00Z"))).toBe("2026-12-19");
    expect(dateRange("2028-02-28", "2028-03-01", "2028-02-28", 7)).toEqual([
      "2028-02-28", "2028-02-29", "2028-03-01",
    ]);
    expect(() => dateRange("2028-02-28", "2028-03-01", "2028-02-28", 2)).toThrow("BORROW_DURATION_EXCEEDED");
    expect(() => dateRange("2028-02-28", "2028-03-01", "2028-01-01", 7)).toThrow("BOOKING_WINDOW_EXCEEDED");
    expect(canTransition("REQUESTED", "APPROVED", "owner")).toBe(true);
    expect(canTransition("REQUESTED", "APPROVED", "borrower")).toBe(false);
    expect(canTransition("CHECKED_OUT", "CANCELLED", "owner")).toBe(false);
    expect(isOverdue("RETURN_PENDING", "2026-12-17", "2026-12-18")).toBe(true);
  });

  it("seeds all seven collections idempotently and keeps unique constraints", async () => {
    const config = parseConfig({
      NODE_ENV: "test", MONGODB_URI: replicaSet.getUri("sharenest_test"),
      MONGODB_DB_NAME: "sharenest_test", JWT_SECRET: "x".repeat(32),
      APP_ORIGIN: "http://localhost:5173",
    });
    const connection = await connectDatabase(config);
    const input = { inviteCode: "synthetic-invite-code-1234", password: "synthetic-password-1234", now: DateTime.fromISO("2026-12-18T12:00:00Z") };
    await seedDemo(connection, input);
    const db = connection.db!;
    const names = ["users", "communities", "items", "reservations", "reservationSlots", "activities", "notifications"];
    const counts = await Promise.all(names.map((name) => db.collection(name).countDocuments()));
    expect(counts[0]).toBe(5);
    expect(counts[1]).toBe(1);
    expect(counts[2]).toBe(16);
    expect(counts[3]).toBe(12);
    expect(counts[4]).toBeGreaterThan(0);
    expect(counts[5]).toBeGreaterThan(28);
    expect(counts[6]).toBe(1);

    const before = await reservationModel(connection).findOne({ status: "APPROVED" }).lean();
    const beforeItem = await itemModel(connection).findOne({ title: "Garden Spade" }).lean();
    await seedDemo(connection, { ...input, now: DateTime.fromISO("2026-12-20T12:00:00Z") });
    expect(await Promise.all(names.map((name) => db.collection(name).countDocuments()))).toEqual(counts);
    const after = await reservationModel(connection).findById(before!._id).lean();
    expect(after?.startDate).toBe(before?.startDate);
    expect((await itemModel(connection).findById(beforeItem!._id).lean())?.updatedAt.getTime()).toBe(beforeItem?.updatedAt.getTime());

    const users = userModel(connection);
    const itemRecords = await itemModel(connection).find().lean();
    expect(itemRecords.every((item) => item.imageUrls.length === 1 && /^\/images\/items\/[a-z0-9-]+\.webp$/.test(item.imageUrls[0]!))).toBe(true);
    expect(itemRecords.find((item) => item.title === "Garden Spade")?.category).toBe("GARDENING");
    expect(itemRecords.find((item) => item.title === "Stand Mixer")?.category).toBe("KITCHEN");
    const spade = itemRecords.find((item) => item.title === "Garden Spade")!;
    const drill = itemRecords.find((item) => item.title === "Cordless Drill")!;
    await itemModel(connection).updateOne({ _id: spade._id }, { $set: { category: "HAND_TOOLS", imageUrls: [] } });
    await itemModel(connection).updateOne({ _id: drill._id }, { $set: { imageUrls: ["https://example.test/custom.webp"] } });
    const manual = await itemModel(connection).create({
      ownerId: spade.ownerId, communityId: spade.communityId, title: "Owner-created item",
      description: "A manually created listing that the demo seed must preserve.",
      category: "OTHER", condition: "GOOD", imageUrls: [], maxBorrowDays: 7,
    });
    await seedDemo(connection, input);
    const corrected = await itemModel(connection).findById(spade._id).lean();
    expect(corrected?.category).toBe("GARDENING");
    expect(corrected?.imageUrls).toEqual(["/images/items/garden-spade.webp"]);
    expect((await itemModel(connection).findById(drill._id).lean())?.imageUrls).toEqual(["https://example.test/custom.webp"]);
    expect((await itemModel(connection).findById(manual._id).lean())?.title).toBe("Owner-created item");
    expect(await db.collection("items").countDocuments()).toBe(17);
    expect(await db.collection("reservations").countDocuments()).toBe(12);
    const existing = await users.findOne().lean();
    await expect(users.create({ name: "Duplicate", email: existing!.email, passwordHash: "hash", communityId: existing!.communityId })).rejects.toMatchObject({ code: 11000 });
    const communities = communityModel(connection);
    const originalCommunity = await communities.findOne().select("+inviteCodeHash").lean();
    await expect(communities.create({ name: "Duplicate community", inviteCodeHash: originalCommunity!.inviteCodeHash, timezone: "Asia/Kolkata" })).rejects.toMatchObject({ code: 11000 });
    const slots = slotModel(connection);
    const originalSlot = await slots.findOne().lean();
    await expect(slots.create({ itemId: originalSlot!.itemId, reservationId: new Types.ObjectId(), date: originalSlot!.date })).rejects.toMatchObject({ code: 11000 });

    const reservations = await reservationModel(connection).find().lean();
    const items = await itemModel(connection).find().lean();
    for (const reservation of reservations) {
      const item = items.find((candidate) => candidate._id.equals(reservation.itemId))!;
      expect(item.ownerId.equals(reservation.ownerId)).toBe(true);
      expect(item.communityId.equals(reservation.communityId)).toBe(true);
      expect(reservation.ownerId.equals(reservation.borrowerId)).toBe(false);
      if (["CHECKED_OUT", "RETURN_PENDING"].includes(reservation.status)) {
        expect(item.currentLoanId?.equals(reservation._id)).toBe(true);
      }
    }

    const freeItem = await itemModel(connection).findOne({ currentLoanId: null }).lean();
    const contenders = [new Types.ObjectId(), new Types.ObjectId()];
    const results = await Promise.all(contenders.map((loanId) =>
      itemModel(connection).updateOne({ _id: freeItem!._id, currentLoanId: null }, { $set: { currentLoanId: loanId } }),
    ));
    expect(results.reduce((sum, result) => sum + result.modifiedCount, 0)).toBe(1);
    const claimed = await itemModel(connection).findById(freeItem!._id).lean();
    expect(contenders.some((id) => id.equals(claimed!.currentLoanId))).toBe(true);
  }, 90_000);
});
