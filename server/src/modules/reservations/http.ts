import { notificationModel } from '../notifications/model.js';
import { Router, type Request } from 'express';
import { type Connection, type Types, type HydratedDocument } from 'mongoose';
import { z } from 'zod';
import { itemConditions, reservationStatuses, type ReservationStatus, type ActivityAction } from '@sharenest/contracts';
import { DateTime } from 'luxon';
import { HttpError } from '../auth-http.js';
import { itemModel } from '../items/model.js';
import { userModel } from '../users/model.js';
import { activityModel, recordActivity } from '../activities/model.js';
import { reservationModel, slotModel, type ReservationRecord } from './model.js';
import { communityToday, dateRange, DateRuleError, isCalendarDate, isOverdue } from './domain/dates.js';
import { canTransition } from './domain/state.js';
import { expireItemReservations } from './expiration.js';
import { withTransaction } from '../../shared/database/connection.js';

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const requestSchema = z.strictObject({itemId:id,startDate:z.string().refine(isCalendarDate),endDate:z.string().refine(isCalendarDate),purpose:z.string().trim().min(5).max(500),borrowerNote:z.string().trim().max(500).optional()});
const snapshot = z.strictObject({condition:z.enum(itemConditions),isFunctional:z.boolean(),accessories:z.array(z.string().trim().min(1).max(100)).max(10).default([]),damageNotes:z.string().trim().max(500).optional()});
const reason = z.strictObject({reason:z.string().trim().max(500).optional()});
const empty = z.strictObject({});
const pagination = z.strictObject({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(50).default(20),status:z.enum(reservationStatuses).optional()});
const operations = {approve:['APPROVED','RESERVATION_APPROVED'],reject:['REJECTED','RESERVATION_REJECTED'],cancel:['CANCELLED','RESERVATION_CANCELLED'],handover:['CHECKED_OUT','ITEM_HANDED_OVER'],'initiate-return':['RETURN_PENDING','RETURN_INITIATED'],'confirm-return':['COMPLETED','RETURN_CONFIRMED']} as const satisfies Record<string,readonly [ReservationStatus,ActivityAction]>;
type Membership = (req:Request)=>Promise<{user:{_id:Types.ObjectId};community:{_id:Types.ObjectId;timezone:string}}>;
type Reservation = HydratedDocument<ReservationRecord>;
function conflict(code:string,message:string):never {throw new HttpError(409,code,message);}
function dates(start:string,end:string,today:string,max:number){try{return dateRange(start,end,today,max);}catch(e){if(e instanceof DateRuleError)throw new HttpError(400,e.code,'Invalid reservation dates');throw e;}}
export function createReservationsRouter(connection:Connection,membership:Membership){
 const router=Router(), reservations=reservationModel(connection), items=itemModel(connection), slots=slotModel(connection), users=userModel(connection);
 async function dto(r:Reservation,viewer:Types.ObjectId,today:string){
  const [item,owner,borrower]=await Promise.all([items.findById(r.itemId).select('+pickupInstructions'),users.findById(r.ownerId).select('name avatarUrl'),users.findById(r.borrowerId).select('name avatarUrl')]);
  const actor=r.ownerId.equals(viewer)?'owner':'borrower';
  const pickup=actor==='owner'||['APPROVED','CHECKED_OUT','RETURN_PENDING'].includes(r.status);
  const person=(u:typeof owner)=>u?{id:u._id.toString(),name:u.name,avatarUrl:u.avatarUrl??null}:null;
  return {id:r._id.toString(),status:r.status,startDate:r.startDate,endDate:r.endDate,durationDays:DateTime.fromISO(r.endDate,{zone:'utc'}).diff(DateTime.fromISO(r.startDate,{zone:'utc'}),'days').days+1,purpose:r.purpose,borrowerNote:r.borrowerNote??'',item:item?{id:item._id.toString(),title:item.title,condition:item.condition,imageUrls:item.imageUrls,...(pickup?{pickupInstructions:item.pickupInstructions??''}:{})}:null,owner:person(owner),borrower:person(borrower),handoverCondition:r.handoverCondition,returnCondition:r.returnCondition,approvedAt:r.approvedAt,rejectedAt:r.rejectedAt,cancelledAt:r.cancelledAt,expiredAt:r.expiredAt,checkedOutAt:r.checkedOutAt,returnRequestedAt:r.returnRequestedAt,completedAt:r.completedAt,rejectionReason:r.rejectionReason,cancellationReason:r.cancellationReason,createdAt:r.createdAt,isOverdue:isOverdue(r.status,r.endDate,today),permittedActions:Object.entries(operations).filter(([,v])=>canTransition(r.status,v[0],actor)).map(([key])=>key)};
 }
 async function scoped(req:Request){
  const {user,community}=await membership(req), reservationId=id.parse(req.params.reservationId);
  const filter={_id:reservationId,communityId:community._id,$or:[{ownerId:user._id},{borrowerId:user._id}]};
  const r=await reservations.findOne(filter);if(!r)throw new HttpError(404,'RESERVATION_NOT_FOUND','Reservation not found');
  const today=communityToday(community.timezone);await expireItemReservations(connection,r.itemId,today);
  const fresh=await reservations.findOne(filter);if(!fresh)throw new HttpError(404,'RESERVATION_NOT_FOUND','Reservation not found');
  return {r:fresh,user,community,today};
 }
 router.post('/',async(req,res)=>{
  const {user,community}=await membership(req),input=requestSchema.parse(req.body),today=communityToday(community.timezone);
  const existing=await items.findOne({_id:input.itemId,communityId:community._id});if(!existing)throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
  await expireItemReservations(connection,existing._id,today);
  const r=await withTransaction(connection,async session=>{
   const item=await items.findOne({_id:existing._id,communityId:community._id}).session(session);if(!item)throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
   if(item.ownerId.equals(user._id))throw new HttpError(403,'SELF_BORROWING_NOT_ALLOWED','Cannot borrow your own item');
   if(item.listingStatus!=='ACTIVE'||item.condition==='NEEDS_REPAIR')conflict('ITEM_NOT_ACCEPTING_REQUESTS','Item is not accepting requests');
   dates(input.startDate,input.endDate,today,item.maxBorrowDays);
   item.reservationVersion++;await item.save({session});
   const created=new reservations({...input,itemId:item._id,ownerId:item.ownerId,borrowerId:user._id,communityId:community._id,status:'REQUESTED'});await created.save({session});
   await recordActivity(connection,{communityId:community._id,actorId:user._id,actorType:'USER',itemId:item._id,reservationId:created._id,action:'RESERVATION_REQUESTED',previousStatus:null,newStatus:'REQUESTED'},session);await new (notificationModel(connection))({recipientId:item.ownerId,communityId:community._id,type:"RESERVATION_REQUESTED",title:"New borrowing request",message:"A neighbor requested your item.",relatedItemId:item._id,relatedReservationId:created._id}).save({session});return created;
  });res.status(201).json({data:await dto(r,user._id,today)});
 });
 for(const side of ['borrowing','lending'] as const)router.get('/'+side,async(req,res)=>{
  const {user,community}=await membership(req),q=pagination.parse(req.query),today=communityToday(community.timezone);
  const base={communityId:community._id,...(side==='borrowing'?{borrowerId:user._id}:{ownerId:user._id})};
  const stale=await reservations.find({...base,$or:[{status:'REQUESTED',startDate:{$lt:today}},{status:'APPROVED',endDate:{$lt:today}}]}).select('itemId');
  for(const itemId of new Set(stale.map(r=>r.itemId.toString()))){const r=stale.find(x=>x.itemId.toString()===itemId);if(r)await expireItemReservations(connection,r.itemId,today);}
  const filter={...base,...(q.status?{status:q.status}:{})};
  const [rows,total]=await Promise.all([reservations.find(filter).sort({createdAt:-1,_id:-1}).skip((q.page-1)*q.limit).limit(q.limit),reservations.countDocuments(filter)]);
  res.json({data:await Promise.all(rows.map(r=>dto(r,user._id,today))),pagination:{page:q.page,limit:q.limit,total,totalPages:Math.ceil(total/q.limit)}});
 });
 router.get('/:reservationId',async(req,res)=>{const {r,user,today}=await scoped(req);res.json({data:await dto(r,user._id,today)});});
 router.get('/:reservationId/activities',async(req,res)=>{const {r}=await scoped(req);const rows=await activityModel(connection).find({reservationId:r._id,communityId:r.communityId}).sort({createdAt:1,_id:1}).lean();res.json({data:rows.map(a=>({id:a._id.toString(),actorId:a.actorId,actorType:a.actorType,action:a.action,previousStatus:a.previousStatus,newStatus:a.newStatus,createdAt:a.createdAt}))});});
 for(const operation of Object.keys(operations) as (keyof typeof operations)[])router.patch(`/:reservationId/${operation}`,async(req,res)=>{
  const {r:initial,user,today}=await scoped(req),[target,action]=operations[operation];
  const condition=operation==='handover'||operation==='confirm-return'?snapshot.parse(req.body):null;
  const explanation=operation==='reject'||operation==='cancel'?reason.parse(req.body??{}).reason:undefined;
  if(!condition&&operation!=='reject'&&operation!=='cancel')empty.parse(req.body??{});
  try{
   const result=await withTransaction(connection,async session=>{
    const r=await reservations.findById(initial._id).session(session);if(!r)throw new HttpError(404,'RESERVATION_NOT_FOUND','Reservation not found');
    const actor=r.ownerId.equals(user._id)?'owner':'borrower';
    if((operation==='initiate-return'&&actor!=='borrower')||(!['cancel','initiate-return'].includes(operation)&&actor!=='owner')||(operation==='cancel'&&r.status==='REQUESTED'&&actor!=='borrower'))throw new HttpError(403,'FORBIDDEN','Action not permitted');
    if(r.status==='EXPIRED')conflict('RESERVATION_EXPIRED','Reservation expired');
    if(!canTransition(r.status,target,actor))conflict('INVALID_STATE_TRANSITION','Invalid reservation transition');
    const item=await items.findById(r.itemId).session(session);if(!item)throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
    const previousStatus=r.status,now=new Date();
    item.reservationVersion++;
    if(operation==='approve'){
     if(item.listingStatus!=='ACTIVE'||item.condition==='NEEDS_REPAIR')conflict('ITEM_NOT_LENDABLE','Item cannot be approved');
     const days=dates(r.startDate,r.endDate,today,item.maxBorrowDays);
     if(await slots.exists({itemId:item._id,date:{$in:days}}).session(session))conflict('RESERVATION_DATE_CONFLICT','Dates already reserved');
     await item.save({session});
     for(const date of days)await new slots({itemId:item._id,reservationId:r._id,date}).save({session});
     r.approvedAt=now;
    }else{
     if(operation==='reject'){r.rejectedAt=now;if(explanation!==undefined)r.rejectionReason=explanation;}
     if(operation==='cancel'){r.cancelledAt=now;r.cancelledBy=user._id;if(explanation!==undefined)r.cancellationReason=explanation;await slots.deleteMany({reservationId:r._id},{session});}
     if(operation==='handover'){
      if(today<r.startDate||today>r.endDate)conflict('HANDOVER_OUTSIDE_DATE_RANGE','Handover outside reservation dates');
      if(item.currentLoanId)conflict('ITEM_ALREADY_CHECKED_OUT','Item already checked out');
      if(item.listingStatus==='ARCHIVED'||item.condition==='NEEDS_REPAIR'||!condition?.isFunctional||condition.condition==='NEEDS_REPAIR')conflict('ITEM_NOT_LENDABLE','Item is not safe to lend');
      item.currentLoanId=r._id;r.checkedOutAt=now;r.handoverCondition={condition:condition.condition,isFunctional:condition.isFunctional,accessories:condition.accessories,...(condition.damageNotes!==undefined?{damageNotes:condition.damageNotes}:{}),recordedBy:user._id,recordedAt:now};
     }
     if(operation==='initiate-return'){if(!item.currentLoanId?.equals(r._id))conflict('INVALID_STATE_TRANSITION','Loan possession mismatch');r.returnRequestedAt=now;}
     if(operation==='confirm-return'&&condition){
      if(!item.currentLoanId?.equals(r._id))conflict('INVALID_STATE_TRANSITION','Loan possession mismatch');
      item.currentLoanId=null;item.condition=condition.isFunctional?condition.condition:'NEEDS_REPAIR';r.completedAt=now;r.returnCondition={condition:condition.condition,isFunctional:condition.isFunctional,accessories:condition.accessories,...(condition.damageNotes!==undefined?{damageNotes:condition.damageNotes}:{}),recordedBy:user._id,recordedAt:now};await slots.deleteMany({reservationId:r._id,date:{$gt:today}},{session});
     }
     await item.save({session});
    }
    r.status=target;await r.save({session});await recordActivity(connection,{communityId:r.communityId,actorId:user._id,actorType:'USER',itemId:item._id,reservationId:r._id,action,previousStatus,newStatus:target},session);await new (notificationModel(connection))({recipientId:actor==='owner'?r.borrowerId:r.ownerId,communityId:r.communityId,type:action,title:"Reservation updated",message:`Reservation status: ${target}`,relatedItemId:item._id,relatedReservationId:r._id}).save({session});return r;
   });res.json({data:await dto(result,user._id,today)});
  }catch(e){if(operation==='approve'&&typeof e==='object'&&e!==null&&'code' in e&&e.code===11000)conflict('RESERVATION_DATE_CONFLICT','Dates already reserved');throw e;}
 });
 return router;
}
