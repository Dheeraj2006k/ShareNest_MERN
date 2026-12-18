import { Router,type Request } from 'express';
import type { Connection,Types } from 'mongoose';
import { z } from 'zod';
import { notificationModel } from './model.js';
import { HttpError } from '../auth-http.js';
type Membership=(req:Request)=>Promise<{user:{_id:Types.ObjectId};community:{_id:Types.ObjectId}}>;
export function createNotificationsRouter(connection:Connection,membership:Membership){
 const router=Router(),model=notificationModel(connection);
 async function scope(req:Request){const {user,community}=await membership(req);return {recipientId:user._id,communityId:community._id};}
 router.get('/',async(req,res)=>{const filter=await scope(req),{page,limit}=z.strictObject({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(50).default(20)}).parse(req.query);const [rows,total]=await Promise.all([model.find(filter).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),model.countDocuments(filter)]);res.json({data:rows.map(r=>({id:r._id.toString(),type:r.type,title:r.title,message:r.message,relatedItemId:r.relatedItemId,relatedReservationId:r.relatedReservationId,isRead:r.isRead,readAt:r.readAt,createdAt:r.createdAt})),pagination:{page,limit,total,totalPages:Math.ceil(total/limit)}});});
 router.get('/unread-count',async(req,res)=>{res.json({data:{count:await model.countDocuments({...await scope(req),isRead:false})}});});
 router.patch('/read-all',async(req,res)=>{await model.updateMany({...await scope(req),isRead:false},{$set:{isRead:true,readAt:new Date()}});res.status(204).end();});
 router.patch('/:notificationId/read',async(req,res)=>{const filter={...await scope(req),_id:z.string().regex(/^[a-f0-9]{24}$/i).parse(req.params.notificationId)};if(!await model.exists(filter))throw new HttpError(404,'NOTIFICATION_NOT_FOUND','Notification not found');await model.updateOne({...filter,isRead:false},{$set:{isRead:true,readAt:new Date()}});res.status(204).end();});
 return router;
}
