import { type Connection, type Model, Schema, Types } from "mongoose";

export interface UserRecord {
  name: string;
  email: string;
  passwordHash: string;
  communityId: Types.ObjectId | null;
  avatarUrl?: string;
  bio?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserRecord>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    communityId: { type: Schema.Types.ObjectId, ref: "Community", default: null },
    avatarUrl: { type: String, match: /^https:\/\// },
    bio: { type: String, maxlength: 300 },
  },
  { collection: "users", strict: "throw", timestamps: true },
);
userSchema.index({ email: 1 }, { unique: true, name: "uq_user_email" });
userSchema.index({ communityId: 1 });

export function userModel(connection: Connection): Model<UserRecord> {
  return (connection.models.User as Model<UserRecord> | undefined) ?? connection.model<UserRecord>("User", userSchema);
}
