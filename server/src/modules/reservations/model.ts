import { itemConditions, reservationStatuses, type ItemCondition, type ReservationStatus } from "@sharenest/contracts";
import { type Connection, type Model, Schema, Types } from "mongoose";
import { isCalendarDate } from "./domain/dates.js";

export interface ConditionSnapshot {
  condition: ItemCondition;
  isFunctional: boolean;
  accessories: string[];
  damageNotes?: string;
  recordedBy: Types.ObjectId;
  recordedAt: Date;
}

export interface ReservationRecord {
  itemId: Types.ObjectId;
  ownerId: Types.ObjectId;
  borrowerId: Types.ObjectId;
  communityId: Types.ObjectId;
  startDate: string;
  endDate: string;
  status: ReservationStatus;
  purpose: string;
  borrowerNote?: string;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  cancelledAt: Date | null;
  expiredAt: Date | null;
  checkedOutAt: Date | null;
  returnRequestedAt: Date | null;
  completedAt: Date | null;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledBy: Types.ObjectId | null;
  handoverCondition: ConditionSnapshot | null;
  returnCondition: ConditionSnapshot | null;
  createdAt: Date;
  updatedAt: Date;
}

const snapshotSchema = new Schema<ConditionSnapshot>(
  {
    condition: { type: String, required: true, enum: itemConditions },
    isFunctional: { type: Boolean, required: true },
    accessories: { type: [String], default: [], validate: [(values: string[]) => values.length <= 10 && values.every((value) => value.length <= 100), "Invalid accessories"] },
    damageNotes: { type: String, maxlength: 500 },
    recordedBy: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    recordedAt: { type: Date, required: true },
  },
  { _id: false, strict: "throw" },
);

const reservationSchema = new Schema<ReservationRecord>(
  {
    itemId: { type: Schema.Types.ObjectId, required: true, ref: "Item" },
    ownerId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    borrowerId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    communityId: { type: Schema.Types.ObjectId, required: true, ref: "Community" },
    startDate: { type: String, required: true, validate: isCalendarDate },
    endDate: { type: String, required: true, validate: isCalendarDate },
    status: { type: String, required: true, default: "REQUESTED", enum: reservationStatuses },
    purpose: { type: String, required: true, minlength: 5, maxlength: 500 },
    borrowerNote: { type: String, maxlength: 500 },
    approvedAt: { type: Date, default: null }, rejectedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null }, expiredAt: { type: Date, default: null },
    checkedOutAt: { type: Date, default: null }, returnRequestedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    rejectionReason: { type: String, maxlength: 500 }, cancellationReason: { type: String, maxlength: 500 },
    cancelledBy: { type: Schema.Types.ObjectId, default: null, ref: "User" },
    handoverCondition: { type: snapshotSchema, default: null },
    returnCondition: { type: snapshotSchema, default: null },
  },
  { collection: "reservations", strict: "throw", timestamps: true },
);
reservationSchema.index({ borrowerId: 1, createdAt: -1, _id: -1 });
reservationSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
reservationSchema.index({ ownerId: 1, status: 1, createdAt: -1, _id: -1 });
reservationSchema.index({ itemId: 1, status: 1, endDate: 1 });
reservationSchema.index({ status: 1, startDate: 1 });
reservationSchema.index({ status: 1, endDate: 1 });

export interface SlotRecord {
  itemId: Types.ObjectId;
  reservationId: Types.ObjectId;
  date: string;
  createdAt: Date;
}

const slotSchema = new Schema<SlotRecord>(
  {
    itemId: { type: Schema.Types.ObjectId, required: true, ref: "Item" },
    reservationId: { type: Schema.Types.ObjectId, required: true, ref: "Reservation" },
    date: { type: String, required: true, validate: isCalendarDate },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "reservationSlots", strict: "throw" },
);
slotSchema.index({ itemId: 1, date: 1 }, { unique: true, name: "uq_reservation_slot_item_date" });
slotSchema.index({ reservationId: 1 });

export function reservationModel(connection: Connection): Model<ReservationRecord> {
  return (connection.models.Reservation as Model<ReservationRecord> | undefined) ?? connection.model<ReservationRecord>("Reservation", reservationSchema);
}
export function slotModel(connection: Connection): Model<SlotRecord> {
  return (connection.models.ReservationSlot as Model<SlotRecord> | undefined) ?? connection.model<SlotRecord>("ReservationSlot", slotSchema);
}
