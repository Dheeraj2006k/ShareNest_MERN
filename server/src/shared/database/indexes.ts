import type { Connection } from "mongoose";

const requiredIndexes = [
  { collection: "users", name: "uq_user_email", key: { email: 1 } },
  {
    collection: "communities",
    name: "uq_community_invite_hash",
    key: { inviteCodeHash: 1 },
  },
  {
    collection: "reservationSlots",
    name: "uq_reservation_slot_item_date",
    key: { itemId: 1, date: 1 },
  },
] as const;

export class IndexVerificationError extends Error {}

export async function ensureRequiredIndexes(
  connection: Connection,
): Promise<void> {
  const db = connection.db;
  if (!db) throw new IndexVerificationError("Database is not connected");

  for (const expected of requiredIndexes) {
    const exists = await db
      .listCollections({ name: expected.collection }, { nameOnly: true })
      .hasNext();
    if (!exists) await db.createCollection(expected.collection);
    const collection = db.collection(expected.collection);
    let indexes = await collection.listIndexes().toArray();
    if (!indexes.some((index) => index.name === expected.name)) {
      await collection.createIndex(expected.key, {
        name: expected.name,
        unique: true,
      });
      indexes = await collection.listIndexes().toArray();
    }

    const actual = indexes.find((index) => index.name === expected.name);
    if (
      !actual ||
      JSON.stringify(actual.key) !== JSON.stringify(expected.key) ||
      actual.unique !== true ||
      actual.sparse === true ||
      actual.partialFilterExpression !== undefined ||
      actual.expireAfterSeconds !== undefined ||
      actual.hidden === true ||
      actual.collation !== undefined
    ) {
      throw new IndexVerificationError(
        `Required index ${expected.collection}.${expected.name} is incompatible`,
      );
    }
  }
}
