import { activityActions, reservationStatuses, type ActivityAction, type ReservationStatus } from "@sharenest/contracts";
import { type ClientSession, type Connection, type Model, Schema, Types } from "mongoose";

export interface ActivityRecord {
  communityId: Types.ObjectId;
  actorId: Types.ObjectId | null;
  actorType: "USER" | "SYSTEM";
  itemId: Types.ObjectId;
  reservationId: Types.ObjectId | null;
  action: ActivityAction;
  previousStatus: ReservationStatus | null;
  newStatus: ReservationStatus | null;
  createdAt: Date;
}

const activitySchema = new Schema<ActivityRecord>(
  {
    communityId: { type: Schema.Types.ObjectId, required: true, ref: "Community" },
    actorId: { type: Schema.Types.ObjectId, default: null, ref: "User" },
    actorType: { type: String, required: true, enum: ["USER", "SYSTEM"] },
    itemId: { type: Schema.Types.ObjectId, required: true, ref: "Item" },
    reservationId: { type: Schema.Types.ObjectId, default: null, ref: "Reservation" },
    action: { type: String, required: true, enum: activityActions },
    previousStatus: { type: String, default: null, enum: [...reservationStatuses, null] },
    newStatus: { type: String, default: null, enum: [...reservationStatuses, null] },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "activities", strict: "throw" },
);
activitySchema.index({ reservationId: 1, createdAt: 1 });
activitySchema.index({ itemId: 1, createdAt: 1 });

export function activityModel(connection: Connection): Model<ActivityRecord> {
  return (connection.models.Activity as Model<ActivityRecord> | undefined) ?? connection.model<ActivityRecord>("Activity", activitySchema);
}

export async function recordActivity(
  connection: Connection,
  input: Omit<ActivityRecord, "createdAt">,
  session: ClientSession,
): Promise<void> {
  await activityModel(connection).create([input], { session });
}
