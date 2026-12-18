import { Router, type Request } from 'express';
import type { Connection, Types, QueryFilter } from 'mongoose';
import { reservationModel, type ReservationRecord } from './reservations/model.js';
import { itemModel } from './items/model.js';
import { activityModel } from './activities/model.js';
import { communityToday } from './reservations/domain/dates.js';
import { expireItemReservations } from './reservations/expiration.js';
type Membership = (req: Request) => Promise<{user:{_id:Types.ObjectId};community:{_id:Types.ObjectId;timezone:string}}>;
export function createDashboardRouter(connection:Connection,membership:Membership){
 const router=Router(), reservations=reservationModel(connection),items=itemModel(connection);
 router.get('/',async(req,res)=>{
  const {user,community}=await membership(req),today=communityToday(community.timezone);
  const scope={communityId:community._id,$or:[{ownerId:user._id},{borrowerId:user._id}]};
  const stale=await reservations.find({...scope,$and:[{$or:[{status:'REQUESTED',startDate:{$lt:today}},{status:'APPROVED',endDate:{$lt:today}}]}]}).select('itemId');
  for(const itemId of new Map(stale.map(r=>[r.itemId.toString(),r.itemId])).values())await expireItemReservations(connection,itemId,today);
  const active={ $in:['CHECKED_OUT','RETURN_PENDING'] as ReservationRecord['status'][] };
  const borrowing:QueryFilter<ReservationRecord>={communityId:community._id,borrowerId:user._id,status:active};
  const lending:QueryFilter<ReservationRecord>={communityId:community._id,ownerId:user._id,status:active};
  const pending:QueryFilter<ReservationRecord>={communityId:community._id,ownerId:user._id,status:'REQUESTED'};
  const overdue:QueryFilter<ReservationRecord>={...scope,status:active,endDate:{$lt:today}};
  async function list(filter:QueryFilter<ReservationRecord>){
   const rows=await reservations.find(filter).sort({startDate:1,_id:1}).limit(5);
   return Promise.all(rows.map(async r=>{const item=await items.findById(r.itemId).select('title');return {id:r._id.toString(),itemId:r.itemId.toString(),itemTitle:item?.title??'Unavailable item',status:r.status,startDate:r.startDate,endDate:r.endDate,isOwner:r.ownerId.equals(user._id),isOverdue:['CHECKED_OUT','RETURN_PENDING'].includes(r.status)&&r.endDate<today};}));
  }
  const [activeListings,pendingIncomingRequests,currentlyBorrowing,currentlyLending,overdueLoans,needsAttention,upcomingPickups,upcomingReturns,currentBorrowing,currentLending]=await Promise.all([
   items.countDocuments({communityId:community._id,ownerId:user._id,listingStatus:'ACTIVE'}),reservations.countDocuments(pending),reservations.countDocuments(borrowing),reservations.countDocuments(lending),reservations.countDocuments(overdue),list({...scope,$and:[{$or:[{ownerId:user._id,status:'REQUESTED'},{ownerId:user._id,status:'RETURN_PENDING'},{status:active,endDate:{$lt:today}}]}]}),list({...scope,status:'APPROVED'}),list({...scope,status:active}),list(borrowing),list(lending)]);
  const ids=await reservations.find(scope).select('_id');
  const recentActivity=await activityModel(connection).find({communityId:community._id,reservationId:{$in:ids.map(r=>r._id)}}).sort({createdAt:-1,_id:-1}).limit(5).select('action reservationId itemId createdAt').lean();
  res.json({data:{summary:{activeListings,pendingIncomingRequests,currentlyBorrowing,currentlyLending,overdueLoans},needsAttention,upcomingPickups,upcomingReturns,currentBorrowing,currentLending,recentActivity}});
 });return router;
}
