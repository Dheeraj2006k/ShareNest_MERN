import { type Connection, type Model, Schema, Types } from "mongoose";

export interface NotificationRecord {
  recipientId: Types.ObjectId;
  communityId: Types.ObjectId;
  type: string;
  title: string;
  message: string;
  relatedItemId: Types.ObjectId | null;
  relatedReservationId: Types.ObjectId | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationRecord>(
  {
    recipientId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    communityId: { type: Schema.Types.ObjectId, required: true, ref: "Community" },
    type: { type: String, required: true, maxlength: 80 },
    title: { type: String, required: true, maxlength: 100 },
    message: { type: String, required: true, maxlength: 300 },
    relatedItemId: { type: Schema.Types.ObjectId, default: null, ref: "Item" },
    relatedReservationId: { type: Schema.Types.ObjectId, default: null, ref: "Reservation" },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "notifications", strict: "throw" },
);
notificationSchema.index({ recipientId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1, _id: -1 });

export function notificationModel(connection: Connection): Model<NotificationRecord> {
  return (connection.models.Notification as Model<NotificationRecord> | undefined) ?? connection.model<NotificationRecord>("Notification", notificationSchema);
}
