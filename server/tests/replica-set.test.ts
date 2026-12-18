import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose, { type Connection, Schema, type Model, Types } from "mongoose";

type Event = { name: string };
type Slot = {
  itemId: Types.ObjectId;
  reservationId: Types.ObjectId;
  date: string;
};

describe("M0.2 local replica-set feasibility", () => {
  let replicaSet: MongoMemoryReplSet | undefined;
  let connection: Connection | undefined;
  let EventModel: Model<Event>;
  let SlotModel: Model<Slot>;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({
      binary: { version: "8.2.6" },
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    // The URI comes only from the isolated process created above.
    connection = await mongoose
      .createConnection(replicaSet.getUri("sharenest_m0_feasibility"))
      .asPromise();
    const buildInfo = await connection.db!.admin().command({ buildInfo: 1 });
    expect(buildInfo.version).toBe("8.2.6");

    EventModel = connection.model<Event>(
      "FeasibilityEvent",
      new Schema<Event>(
        { name: { type: String, required: true } },
        { collection: "feasibilityEvents" },
      ),
    );
    const slotSchema = new Schema<Slot>(
      {
        itemId: { type: Schema.Types.ObjectId, required: true },
        reservationId: { type: Schema.Types.ObjectId, required: true },
        date: { type: String, required: true },
      },
      { collection: "feasibilitySlots" },
    );
    slotSchema.index(
      { itemId: 1, date: 1 },
      { unique: true, name: "uq_reservation_slot_item_date" },
    );
    SlotModel = connection.model<Slot>("FeasibilitySlot", slotSchema);
    await EventModel.createCollection();
    await SlotModel.createCollection();
    await SlotModel.createIndexes();
  }, 180_000);

  afterAll(async () => {
    await connection?.close();
    await replicaSet?.stop();
  });

  it("commits one transaction and rolls back another", async () => {
    if (!connection)
      throw new Error("Replica-set connection was not initialized");

    await connection.transaction(async (session) => {
      await EventModel.create([{ name: "committed" }], { session });
    });
    expect(await EventModel.countDocuments({ name: "committed" })).toBe(1);

    await expect(
      connection.transaction(async (session) => {
        await EventModel.create([{ name: "rolled-back" }], { session });
        throw new Error("abort feasibility transaction");
      }),
    ).rejects.toThrow("abort feasibility transaction");
    expect(await EventModel.countDocuments({ name: "rolled-back" })).toBe(0);
  });

  it("allows exactly one concurrent transaction to claim the same item and date", async () => {
    if (!connection)
      throw new Error("Replica-set connection was not initialized");

    const itemId = new Types.ObjectId();
    const date = "2026-12-20";
    const reservations = [new Types.ObjectId(), new Types.ObjectId()];
    const attempts = reservations.map((reservationId) =>
      connection!.transaction(async (session) => {
        await SlotModel.create([{ itemId, reservationId, date }], { session });
      }),
    );
    const results = await Promise.allSettled(attempts);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toMatchObject({ code: 11000 });

    const slots = await SlotModel.find({ itemId, date }).lean();
    expect(slots).toHaveLength(1);
    expect(
      reservations.some((reservationId) =>
        reservationId.equals(slots[0]!.reservationId),
      ),
    ).toBe(true);
    const indexes = await SlotModel.collection.indexes();
    expect(indexes).toContainEqual(
      expect.objectContaining({
        name: "uq_reservation_slot_item_date",
        key: { itemId: 1, date: 1 },
        unique: true,
      }),
    );
    const slotIndex = indexes.find(
      (index) => index.name === "uq_reservation_slot_item_date",
    );
    expect(slotIndex?.partialFilterExpression).toBeUndefined();
    expect(slotIndex?.sparse).toBeUndefined();
  });
});
