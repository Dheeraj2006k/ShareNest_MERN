import { notificationModel } from '../notifications/model.js';
import type { Connection, Types } from 'mongoose';
import { reservationModel, slotModel } from './model.js';
import { itemModel } from '../items/model.js';
import { recordActivity } from '../activities/model.js';
import { withTransaction } from '../../shared/database/connection.js';

export async function expireItemReservations(connection: Connection, itemId: Types.ObjectId, today: string) {
  const reservations = reservationModel(connection);
  const filter = { itemId, $or: [{status: 'REQUESTED' as const, startDate: {$lt: today}}, {status: 'APPROVED' as const, endDate: {$lt: today}}] };
  if (!await reservations.exists(filter)) return;
  await withTransaction(connection, async session => {
    await itemModel(connection).updateOne({_id:itemId}, {$inc:{reservationVersion:1}}, {session});
    for (const r of await reservations.find(filter).session(session)) {
      const previousStatus = r.status;
      r.status = 'EXPIRED'; r.expiredAt = new Date();
      await r.save({session});
      await slotModel(connection).deleteMany({reservationId:r._id}, {session});
      await recordActivity(connection,{communityId:r.communityId,actorId:null,actorType:'SYSTEM',itemId,reservationId:r._id,action:'RESERVATION_EXPIRED',previousStatus,newStatus:'EXPIRED'},session);
      for(const recipientId of previousStatus==='APPROVED'?[r.borrowerId,r.ownerId]:[r.borrowerId])await new (notificationModel(connection))({recipientId,communityId:r.communityId,type:'RESERVATION_EXPIRED',title:'Reservation expired',message:'The reservation expired before pickup or approval.',relatedItemId:itemId,relatedReservationId:r._id}).save({session});
    }
  });
}
