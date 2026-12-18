import type { Connection } from "mongoose";
import { activityModel } from "../../modules/activities/model.js";
import { communityModel } from "../../modules/communities/model.js";
import { itemModel } from "../../modules/items/model.js";
import { notificationModel } from "../../modules/notifications/model.js";
import { reservationModel, slotModel } from "../../modules/reservations/model.js";
import { userModel } from "../../modules/users/model.js";

export async function ensureModelIndexes(connection: Connection): Promise<void> {
  const models = [
    userModel(connection), communityModel(connection), itemModel(connection),
    reservationModel(connection), slotModel(connection), activityModel(connection), notificationModel(connection),
  ];
  for (const model of models) {
    await model.createCollection();
    await model.createIndexes();
  }
}
