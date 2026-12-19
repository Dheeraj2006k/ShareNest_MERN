import { createHash } from "node:crypto";
import { type ActivityAction, type ItemCategory, type ReservationStatus } from "@sharenest/contracts";
import bcrypt from "bcrypt";
import { DateTime } from "luxon";
import { type Connection, Types } from "mongoose";
import { activityModel } from "../modules/activities/model.js";
import { communityModel } from "../modules/communities/model.js";
import { itemModel } from "../modules/items/model.js";
import { notificationModel } from "../modules/notifications/model.js";
import { communityToday } from "../modules/reservations/domain/dates.js";
import { reservationModel, slotModel, type ConditionSnapshot } from "../modules/reservations/model.js";
import { userModel } from "../modules/users/model.js";
import { withTransaction } from "../shared/database/connection.js";

const names = ["Alex", "Priya", "Rahul", "Meera", "Sam"] as const;
const demoItems = [
  { title: "Cordless Drill", category: "POWER_TOOLS", image: "cordless-drill" },
  { title: "Garden Spade", category: "GARDENING", image: "garden-spade" },
  { title: "Pressure Washer", category: "CLEANING", image: "pressure-washer" },
  { title: "Stand Mixer", category: "KITCHEN", image: "stand-mixer" },
  { title: "Circular Saw", category: "POWER_TOOLS", image: "circular-saw" },
  { title: "Hedge Trimmer", category: "GARDENING", image: "hedge-trimmer" },
  { title: "Steam Cleaner", category: "CLEANING", image: "steam-cleaner" },
  { title: "Camping Stove", category: "OUTDOOR", image: "camping-stove" },
  { title: "Socket Wrench Set", category: "HAND_TOOLS", image: "socket-wrench-set" },
  { title: "Ladder", category: "HOUSEHOLD", image: "ladder" },
  { title: "Leaf Blower", category: "GARDENING", image: "leaf-blower" },
  { title: "Food Processor", category: "KITCHEN", image: "food-processor" },
  { title: "Electric Sander", category: "POWER_TOOLS", image: "electric-sander" },
  { title: "Pruning Shears", category: "GARDENING", image: "pruning-shears" },
  { title: "Vacuum Cleaner", category: "CLEANING", image: "vacuum-cleaner" },
  { title: "Camping Lantern", category: "OUTDOOR", image: "camping-lantern" },
] as const satisfies readonly { title: string; category: ItemCategory; image: string }[];
const titles = demoItems.map((item) => item.title);
const states: { status: ReservationStatus; start: number; end: number }[] = [
  { status: "REQUESTED", start: 4, end: 5 },
  { status: "APPROVED", start: 2, end: 3 },
  { status: "REJECTED", start: 6, end: 7 },
  { status: "CANCELLED", start: 8, end: 9 },
  { status: "EXPIRED", start: -4, end: -3 },
  { status: "CHECKED_OUT", start: -1, end: 1 },
  { status: "RETURN_PENDING", start: -1, end: 2 },
  { status: "COMPLETED", start: -7, end: -5 },
  { status: "CHECKED_OUT", start: -4, end: -2 },
  { status: "RETURN_PENDING", start: -5, end: -2 },
  { status: "APPROVED", start: 7, end: 8 },
  { status: "COMPLETED", start: -3, end: -1 },
];

function stableId(label: string): Types.ObjectId {
  return new Types.ObjectId(createHash("sha256").update(`sharenest-demo:${label}`).digest("hex").slice(0, 24));
}

export interface DemoSeedInput {
  inviteCode: string;
  password: string;
  now?: DateTime;
}

export async function seedDemo(connection: Connection, input: DemoSeedInput): Promise<void> {
  if (Buffer.byteLength(input.inviteCode, "utf8") < 16) throw new Error("Demo invite code must be at least 16 bytes");
  const passwordBytes = Buffer.byteLength(input.password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) throw new Error("Demo password must be 8-72 bytes");

  const today = communityToday("Asia/Kolkata", input.now);
  const base = DateTime.fromISO(today, { zone: "utc" });
  const dateAt = (offset: number) => base.plus({ days: offset }).toISODate()!;
  const now = input.now?.toJSDate() ?? new Date();
  const communityId = stableId("community");
  const userIds = names.map((name) => stableId(`user:${name}`));
  const itemIds = titles.map((_, index) => stableId(`item:${index}`));
  const reservationIds = states.map((_, index) => stableId(`reservation:${index}`));
  const hashes = await Promise.all(names.map(() => bcrypt.hash(input.password, 12)));

  const communities = communityModel(connection);
  const users = userModel(connection);
  const items = itemModel(connection);
  const reservations = reservationModel(connection);
  const slots = slotModel(connection);
  const activities = activityModel(connection);
  const notifications = notificationModel(connection);

  await withTransaction(connection, async (session) => {
    if (!(await communities.exists({ _id: communityId }).session(session))) {
      await communities.create([{
        _id: communityId, name: "Green Valley Community", description: "Synthetic neighborhood demo",
        inviteCodeHash: createHash("sha256").update(input.inviteCode).digest("hex"),
        timezone: "Asia/Kolkata", isActive: true,
      }], { session });
    }
    for (let index = 0; index < names.length; index++) {
      const id = userIds[index]!;
      if (!(await users.exists({ _id: id }).session(session))) {
        await users.create([{
          _id: id, name: names[index]!, email: `${names[index]!.toLowerCase()}@demo.sharenest.test`,
          passwordHash: hashes[index]!, communityId,
        }], { session });
      }
    }
    for (let index = 0; index < titles.length; index++) {
      const id = itemIds[index]!;
      const item = demoItems[index]!;
      const imageUrls = ["/images/items/" + item.image + ".webp"];
      const existing = await items.findById(id).session(session);
      if (!existing) {
        const loanIndex = states.findIndex((state, position) => position === index && ["CHECKED_OUT", "RETURN_PENDING"].includes(state.status));
        await items.create([{
          _id: id, ownerId: userIds[index % userIds.length]!, communityId,
          title: titles[index]!, description: `Synthetic demo listing for ${titles[index]}. Shared by a neighbor.`,
          category: item.category, condition: "GOOD",
          imageUrls, maxBorrowDays: 7, listingStatus: "ACTIVE",
          currentLoanId: loanIndex >= 0 ? reservationIds[loanIndex]! : null,
        }], { session });
      } else if (existing.communityId.equals(communityId) && existing.ownerId.equals(userIds[index % userIds.length]!) && existing.title === item.title) {
        const changes: { category?: ItemCategory; imageUrls?: string[] } = {};
        const previousCategory = ["POWER_TOOLS", "HAND_TOOLS", "GARDENING", "CLEANING", "KITCHEN", "HOUSEHOLD", "OUTDOOR", "OTHER"][index % 8];
        if (existing.category === previousCategory && existing.category !== item.category) changes.category = item.category;
        if (existing.imageUrls.length === 0 || existing.imageUrls.every((url) => url.startsWith("/images/items/"))) {
          if (existing.imageUrls.length !== 1 || existing.imageUrls[0] !== imageUrls[0]) changes.imageUrls = imageUrls;
        }
        if (Object.keys(changes).length) await items.updateOne({ _id: id, communityId, ownerId: existing.ownerId, title: item.title }, { $set: changes }, { session });
      }
      const activityId = stableId(`activity:item:${index}`);
      if (!(await activities.exists({ _id: activityId }).session(session))) {
        await activities.create([{
          _id: activityId, communityId, actorId: userIds[index % userIds.length]!, actorType: "USER",
          itemId: id, reservationId: null, action: "ITEM_CREATED", previousStatus: null, newStatus: null,
          createdAt: now,
        }], { session });
      }
    }
    for (let index = 0; index < states.length; index++) {
      const state = states[index]!;
      const reservationId = reservationIds[index]!;
      const itemId = itemIds[index]!;
      const ownerId = userIds[index % userIds.length]!;
      const borrowerId = userIds[(index + 1) % userIds.length]!;
      const handover: ConditionSnapshot = {
        condition: "GOOD", isFunctional: true, accessories: [], recordedBy: ownerId, recordedAt: now,
      };
      const returned: ConditionSnapshot = {
        condition: "GOOD", isFunctional: true, accessories: [], recordedBy: ownerId, recordedAt: now,
      };
      const reservationExists = await reservations.exists({ _id: reservationId }).session(session);
      if (!reservationExists) {
        await reservations.create([{
          _id: reservationId, itemId, ownerId, borrowerId, communityId,
          startDate: dateAt(state.start), endDate: dateAt(state.end), status: state.status,
          purpose: "Borrow for a synthetic home project",
          approvedAt: ["APPROVED", "CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status) ? now : null,
          rejectedAt: state.status === "REJECTED" ? now : null,
          cancelledAt: state.status === "CANCELLED" ? now : null,
          expiredAt: state.status === "EXPIRED" ? now : null,
          checkedOutAt: ["CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status) ? now : null,
          returnRequestedAt: ["RETURN_PENDING", "COMPLETED"].includes(state.status) ? now : null,
          completedAt: state.status === "COMPLETED" ? now : null,
          cancelledBy: state.status === "CANCELLED" ? borrowerId : null,
          handoverCondition: ["CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status) ? handover : null,
          returnCondition: state.status === "COMPLETED" ? returned : null,
        }], { session });
      }
      if (!reservationExists && ["APPROVED", "CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status)) {
        for (let day = state.start; day <= state.end; day++) {
          const date = dateAt(day);
          const slotId = stableId(`slot:${index}:${date}`);
          if (!(await slots.exists({ _id: slotId }).session(session))) {
            await slots.create([{ _id: slotId, itemId, reservationId, date, createdAt: now }], { session });
          }
        }
      }
      const actions: ActivityAction[] = ["RESERVATION_REQUESTED"];
      if (["APPROVED", "CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status)) actions.push("RESERVATION_APPROVED");
      if (state.status === "REJECTED") actions.push("RESERVATION_REJECTED");
      if (state.status === "CANCELLED") actions.push("RESERVATION_CANCELLED");
      if (state.status === "EXPIRED") actions.push("RESERVATION_EXPIRED");
      if (["CHECKED_OUT", "RETURN_PENDING", "COMPLETED"].includes(state.status)) actions.push("ITEM_HANDED_OVER");
      if (["RETURN_PENDING", "COMPLETED"].includes(state.status)) actions.push("RETURN_INITIATED");
      if (state.status === "COMPLETED") actions.push("RETURN_CONFIRMED");
      for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
        const actionId = stableId(`activity:reservation:${index}:${actionIndex}`);
        if (!(await activities.exists({ _id: actionId }).session(session))) {
          const action = actions[actionIndex]!;
          const actorType: "SYSTEM" | "USER" = action === "RESERVATION_EXPIRED" ? "SYSTEM" : "USER";
          await activities.create([{
            _id: actionId, communityId, actorId: action === "RESERVATION_EXPIRED" ? null : action === "RESERVATION_REQUESTED" || action === "RETURN_INITIATED" || action === "RESERVATION_CANCELLED" ? borrowerId : ownerId,
            actorType, itemId, reservationId,
            action, previousStatus: null, newStatus: null,
            createdAt: new Date(now.getTime() + actionIndex * 1000),
          }], { session });
        }
      }
    }
    const notificationId = stableId("notification:approved");
    if (!(await notifications.exists({ _id: notificationId }).session(session))) {
      await notifications.create([{
        _id: notificationId, recipientId: userIds[2]!, communityId, type: "RESERVATION_APPROVED",
        title: "Reservation approved", message: "A synthetic demo reservation was approved.",
        relatedItemId: itemIds[1]!, relatedReservationId: reservationIds[1]!,
        isRead: false, readAt: null, createdAt: now,
      }], { session });
    }
  });
}
