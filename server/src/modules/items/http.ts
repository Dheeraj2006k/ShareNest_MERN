import { expireItemReservations } from "../reservations/expiration.js";
import { Router, type Request } from 'express';
import { type Connection, type HydratedDocument } from 'mongoose';
import { z } from 'zod';
import { itemCategories, itemConditions, type ActivityAction } from '@sharenest/contracts';
import { isAllowedItemImageUrl, itemModel, type ItemRecord } from './model.js';
import { userModel } from '../users/model.js';
import { reservationModel, slotModel } from '../reservations/model.js';
import { communityToday, isCalendarDate } from '../reservations/domain/dates.js';
import { recordActivity } from '../activities/model.js';
import { withTransaction } from '../../shared/database/connection.js';
import { HttpError } from '../auth-http.js';
import { DateTime } from 'luxon';
import type { Types } from 'mongoose';

const fields = z.strictObject({title:z.string().trim().min(3).max(100),description:z.string().trim().min(10).max(1500),category:z.enum(itemCategories),condition:z.enum(itemConditions),maxBorrowDays:z.number().int().min(1).max(14).optional(),usageInstructions:z.string().trim().max(1000).optional(),pickupInstructions:z.string().trim().max(500).optional(),imageUrls:z.array(z.string().max(2048).refine(isAllowedItemImageUrl)).max(4).optional()});
const query = z.strictObject({search:z.string().trim().max(100).optional(),category:z.enum(itemCategories).optional(),condition:z.enum(itemConditions).optional(),sort:z.enum(['newest','oldest','name-asc','name-desc']).default('newest'),page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(50).default(20)});
const idSchema=z.string().regex(/^[a-f0-9]{24}$/i);
type Membership = (req:Request)=>Promise<{user:{_id:Types.ObjectId};community:{_id:Types.ObjectId;timezone:string}}>;
export function createItemsRouter(connection:Connection,membership:Membership){
 const router=Router(), items=itemModel(connection), reservations=reservationModel(connection), slots=slotModel(connection), users=userModel(connection);
 type Item=HydratedDocument<ItemRecord>;
 async function dto(item:Item, viewer:Types.ObjectId, pickup=false){
  const owner=await users.findById(item.ownerId).select('name avatarUrl').lean();
  return {id:item._id.toString(),title:item.title,description:item.description,category:item.category,condition:item.condition,imageUrls:item.imageUrls,usageInstructions:item.usageInstructions??'',maxBorrowDays:item.maxBorrowDays,listingStatus:item.listingStatus,currentlyCheckedOut:!!item.currentLoanId,acceptingRequests:item.listingStatus==='ACTIVE'&&item.condition!=='NEEDS_REPAIR',owner:{id:item.ownerId.toString(),name:owner?.name??'Unknown',avatarUrl:owner?.avatarUrl??null},isOwner:item.ownerId.equals(viewer),createdAt:item.createdAt,updatedAt:item.updatedAt,...(pickup?{pickupInstructions:item.pickupInstructions??''}:{})};
 }
 async function visible(req:Request){
  const {user,community}=await membership(req); const id=idSchema.parse(req.params.itemId);
  const item=await items.findOne({_id:id,communityId:community._id}).select('+pickupInstructions');
  if(!item)throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
  const own=item.ownerId.equals(user._id);
  const participant=!own&&await reservations.exists({itemId:item._id,borrowerId:user._id,communityId:community._id});
  if(item.listingStatus!=='ACTIVE'&&!own&&!participant)throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
  const pickup=own||!!await reservations.exists({itemId:item._id,borrowerId:user._id,communityId:community._id,status:{$in:['APPROVED','CHECKED_OUT','RETURN_PENDING']},$or:[{status:{$ne:'APPROVED'}},{endDate:{$gte:communityToday(community.timezone)}}]});
  return {item,user,community,pickup};
 }
 for(const mine of [false,true])router.get(mine?'/mine':'/',async(req,res)=>{
  const {user,community}=await membership(req), q=query.parse(req.query);
  const filter: {communityId:Types.ObjectId;ownerId?:Types.ObjectId;listingStatus?:ItemRecord['listingStatus'];category?:ItemRecord['category'];condition?:ItemRecord['condition'];$or?:Array<{title:RegExp}|{description:RegExp}>}={communityId:community._id,...(mine?{ownerId:user._id}:{listingStatus:'ACTIVE'})};
  if(q.category)filter.category=q.category;if(q.condition)filter.condition=q.condition;
  if(q.search){const pattern=q.search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=[{title:new RegExp(pattern,'i')},{description:new RegExp(pattern,'i')}];}
  const sort:Record<string,1|-1>=q.sort==='newest'?{createdAt:-1,_id:-1}:q.sort==='oldest'?{createdAt:1,_id:1}:q.sort==='name-asc'?{title:1,_id:1}:{title:-1,_id:-1};
  const [rows,total]=await Promise.all([items.find(filter).sort(sort).skip((q.page-1)*q.limit).limit(q.limit),items.countDocuments(filter)]);
  res.json({data:await Promise.all(rows.map(row=>dto(row,user._id))),pagination:{page:q.page,limit:q.limit,total,totalPages:Math.ceil(total/q.limit)}});
 });
 router.post('/',async(req,res)=>{
  const {user,community}=await membership(req), input=fields.parse(req.body);
  const item=await withTransaction(connection,async session=>{const created=new items({...input,ownerId:user._id,communityId:community._id});await created.save({session});await recordActivity(connection,{communityId:community._id,actorId:user._id,actorType:'USER',itemId:created._id,reservationId:null,action:'ITEM_CREATED',previousStatus:null,newStatus:null},session);return created;});
  res.status(201).json({data:await dto(item,user._id,true)});
 });
 router.get('/:itemId',async(req,res)=>{const {item,user,pickup}=await visible(req);res.json({data:await dto(item,user._id,pickup)});});
 router.get('/:itemId/availability',async(req,res)=>{
  const {item,community}=await visible(req), {from,to}=z.strictObject({from:z.string().refine(isCalendarDate),to:z.string().refine(isCalendarDate)}).parse(req.query);
  const today=communityToday(community.timezone), last=DateTime.fromISO(today,{zone:'utc'}).plus({days:29}).toISODate()!;
  if(from<today||to<from||to>last)throw new HttpError(400,'INVALID_DATE_RANGE','Invalid availability range');
  await expireItemReservations(connection,item._id,today);
  const rows=await slots.find({itemId:item._id,date:{$gte:from,$lte:to}}).sort({date:1}).lean();
  res.json({data:{itemId:item._id.toString(),from,to,reservedDates:rows.map(row=>row.date),maxBorrowDays:item.maxBorrowDays,acceptingRequests:item.listingStatus==='ACTIVE'&&item.condition!=='NEEDS_REPAIR',currentlyCheckedOut:!!item.currentLoanId}});
 });
 for(const operation of ['edit','pause','resume','archive'] as const)router.patch(operation==='edit'?'/:itemId':`/:itemId/${operation}`,async(req,res)=>{
  const {user,community}=await membership(req),id=idSchema.parse(req.params.itemId);
  const input=operation==='edit'?fields.partial().refine(v=>Object.keys(v).length>0).parse(req.body):z.strictObject({}).parse(req.body??{});
  const updated=await withTransaction(connection,async session=>{
   const item=await items.findOne({_id:id,communityId:community._id}).session(session).select('+pickupInstructions');
   if(!item||(!item.ownerId.equals(user._id)&&item.listingStatus!=='ACTIVE'))throw new HttpError(404,'ITEM_NOT_FOUND','Item not found');
   if(!item.ownerId.equals(user._id))throw new HttpError(403,'FORBIDDEN','Owner required');
   if(item.listingStatus==='ARCHIVED')throw new HttpError(409,'ITEM_NOT_LENDABLE','Item is archived');
   const actions:Record<typeof operation,ActivityAction>={edit:'ITEM_UPDATED',pause:'ITEM_PAUSED',resume:'ITEM_RESUMED',archive:'ITEM_ARCHIVED'};
   if(operation==='pause'&&item.listingStatus!=='ACTIVE'||operation==='resume'&&item.listingStatus!=='PAUSED')throw new HttpError(409,'INVALID_STATE_TRANSITION','Invalid listing transition');
   if(operation==='archive'){
    // Expire stale approvals atomically before checking remaining commitments.
    const expired=await reservations.find({itemId:item._id,status:'APPROVED',endDate:{$lt:communityToday(community.timezone)}}).session(session);
    for(const r of expired){r.status='EXPIRED';r.expiredAt=new Date();await r.save({session});await slots.deleteMany({reservationId:r._id},{session});await recordActivity(connection,{communityId:community._id,actorId:null,actorType:'SYSTEM',itemId:item._id,reservationId:r._id,action:'RESERVATION_EXPIRED',previousStatus:'APPROVED',newStatus:'EXPIRED'},session);}
    if(item.currentLoanId||await reservations.exists({itemId:item._id,status:{$in:['APPROVED','CHECKED_OUT','RETURN_PENDING']}}).session(session))throw new HttpError(409,'ITEM_HAS_ACTIVE_RESERVATIONS','Item has active reservations');
   }
   if(operation==='edit')item.set(input);else {item.listingStatus=operation==='pause'?'PAUSED':operation==='resume'?'ACTIVE':'ARCHIVED';if(operation==='archive')item.archivedAt=new Date();}
   item.reservationVersion+=1;await item.save({session});await recordActivity(connection,{communityId:community._id,actorId:user._id,actorType:'USER',itemId:item._id,reservationId:null,action:actions[operation],previousStatus:null,newStatus:null},session);return item;
  });res.json({data:await dto(updated,user._id,true)});
 });
 return router;
}
