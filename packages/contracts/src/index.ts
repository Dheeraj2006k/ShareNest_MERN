import { z } from "zod";

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    details: z
      .array(z.strictObject({ field: z.string(), message: z.string() }))
      .optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const itemCategories = [
  "POWER_TOOLS", "HAND_TOOLS", "GARDENING", "CLEANING", "KITCHEN", "HOUSEHOLD", "OUTDOOR", "OTHER",
] as const;
export const itemConditions = ["LIKE_NEW", "GOOD", "FAIR", "NEEDS_REPAIR"] as const;
export const listingStatuses = ["ACTIVE", "PAUSED", "ARCHIVED"] as const;
export const reservationStatuses = [
  "REQUESTED", "APPROVED", "REJECTED", "CANCELLED", "EXPIRED", "CHECKED_OUT", "RETURN_PENDING", "COMPLETED",
] as const;
export const activityActions = [
  "ITEM_CREATED", "ITEM_UPDATED", "ITEM_PAUSED", "ITEM_RESUMED", "ITEM_ARCHIVED",
  "RESERVATION_REQUESTED", "RESERVATION_APPROVED", "RESERVATION_REJECTED", "RESERVATION_CANCELLED", "RESERVATION_EXPIRED",
  "ITEM_HANDED_OVER", "RETURN_INITIATED", "RETURN_CONFIRMED",
] as const;

export type ItemCategory = (typeof itemCategories)[number];
export type ItemCondition = (typeof itemConditions)[number];
export type ListingStatus = (typeof listingStatuses)[number];
export type ReservationStatus = (typeof reservationStatuses)[number];
export type ActivityAction = (typeof activityActions)[number];
