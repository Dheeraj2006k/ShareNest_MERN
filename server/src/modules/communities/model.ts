import { type Connection, type Model, Schema } from "mongoose";
import { Info } from "luxon";

export interface CommunityRecord {
  name: string;
  description: string;
  inviteCodeHash: string;
  timezone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const communitySchema = new Schema<CommunityRecord>(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, default: "", maxlength: 500 },
    inviteCodeHash: { type: String, required: true, select: false },
    timezone: { type: String, default: "Asia/Kolkata", required: true, validate: (zone: string) => Info.isValidIANAZone(zone) },
    isActive: { type: Boolean, default: true, required: true },
  },
  { collection: "communities", strict: "throw", timestamps: true },
);
communitySchema.index({ inviteCodeHash: 1 }, { unique: true, name: "uq_community_invite_hash" });

export function communityModel(connection: Connection): Model<CommunityRecord> {
  return (connection.models.Community as Model<CommunityRecord> | undefined) ?? connection.model<CommunityRecord>("Community", communitySchema);
}
