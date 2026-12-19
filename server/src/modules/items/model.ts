import { itemCategories, itemConditions, listingStatuses, type ItemCategory, type ItemCondition, type ListingStatus } from "@sharenest/contracts";
import { type Connection, type Model, Schema, Types } from "mongoose";

export function isAllowedItemImageUrl(value: string): boolean {
  return /^\/images\/items\/[a-z0-9-]+\.webp$/.test(value) ||
    (value.startsWith("https://") && URL.canParse(value));
}

export interface ItemRecord {
  ownerId: Types.ObjectId;
  communityId: Types.ObjectId;
  title: string;
  description: string;
  category: ItemCategory;
  condition: ItemCondition;
  imageUrls: string[];
  usageInstructions?: string;
  pickupInstructions?: string;
  maxBorrowDays: number;
  listingStatus: ListingStatus;
  currentLoanId: Types.ObjectId | null;
  reservationVersion: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const itemSchema = new Schema<ItemRecord>(
  {
    ownerId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    communityId: { type: Schema.Types.ObjectId, required: true, ref: "Community" },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, required: true, minlength: 10, maxlength: 1500 },
    category: { type: String, required: true, enum: itemCategories },
    condition: { type: String, required: true, enum: itemConditions },
    imageUrls: { type: [String], default: [], validate: [(urls: string[]) => urls.length <= 4 && urls.every((url) => url.length <= 2048 && isAllowedItemImageUrl(url)), "Invalid image URLs"] },
    usageInstructions: { type: String, maxlength: 1000 },
    pickupInstructions: { type: String, maxlength: 500, select: false },
    maxBorrowDays: { type: Number, default: 7, min: 1, max: 14, validate: Number.isInteger },
    listingStatus: { type: String, default: "ACTIVE", enum: listingStatuses },
    currentLoanId: { type: Schema.Types.ObjectId, default: null, ref: "Reservation" },
    reservationVersion: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    archivedAt: { type: Date, default: null },
  },
  { collection: "items", strict: "throw", timestamps: true },
);
itemSchema.index({ communityId: 1, listingStatus: 1, createdAt: -1, _id: -1 });
itemSchema.index({ communityId: 1, listingStatus: 1, category: 1, createdAt: -1, _id: -1 });
itemSchema.index({ ownerId: 1, listingStatus: 1, createdAt: -1, _id: -1 });

export function itemModel(connection: Connection): Model<ItemRecord> {
  return (connection.models.Item as Model<ItemRecord> | undefined) ?? connection.model<ItemRecord>("Item", itemSchema);
}
