import { DateTime } from "luxon";
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config/env.js';
import { communityModel } from '../src/modules/communities/model.js';
import { closeDatabase, connectDatabase } from '../src/shared/database/connection.js';
let replica:MongoMemoryReplSet, server:Server, base:string;
const origin='http://localhost:5173';
beforeAll(async()=>{
 replica=await MongoMemoryReplSet.create({binary:{version:'8.2.6'},replSet:{count:1,storageEngine:'wiredTiger'}});
 const config=parseConfig({NODE_ENV:'test',MONGODB_URI:replica.getUri('sharenest_test'),MONGODB_DB_NAME:'sharenest_test',JWT_SECRET:'x'.repeat(32),APP_ORIGIN:origin});
 const connection=await connectDatabase(config);
 for(const code of ['synthetic-invite-one','synthetic-invite-two'])await communityModel(connection).create({name:code,inviteCodeHash:createHash('sha256').update(code).digest('hex')});
 server=createApp(config,connection).listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw new Error('No address');base=`http://127.0.0.1:${address.port}/api/v1`;
},180000);
afterAll(async()=>{if(server)await new Promise<void>(resolve=>server.close(()=>resolve()));await closeDatabase();await replica?.stop();});
async function call(path:string,method='GET',body?:object,cookie='',trusted=true){return fetch(base+path,{method,headers:{...(trusted?{Origin:origin}:{}),...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
async function register(email:string,invite:string){const r=await call('/auth/register','POST',{name:'Test User',email,password:'test-password-123'});expect(r.status).toBe(201);const cookie=r.headers.get('set-cookie')!.split(';')[0]!;expect(r.headers.get('set-cookie')).toContain('HttpOnly');expect(await r.json()).not.toHaveProperty('data.passwordHash');expect((await call('/communities/join','POST',{inviteCode:invite},cookie)).status).toBe(200);return cookie;}
it('concurrent approvals, possession, early return, dashboard and notification privacy',async()=>{
 const owner=await register('owner@example.com','synthetic-invite-one'), a=await register('a@example.com','synthetic-invite-one'), b=await register('b@example.com','synthetic-invite-one'), outsider=await register('other@example.com','synthetic-invite-two');
 const {data:item}=await (await call('/items','POST',{title:'Electric drill',description:'A useful electric drill',category:'POWER_TOOLS',condition:'GOOD',pickupInstructions:'Private location'},owner)).json();
 const today=DateTime.now().setZone('Asia/Kolkata').toISODate()!,tomorrow=DateTime.now().setZone('Asia/Kolkata').plus({days:1}).toISODate()!;
 const input={itemId:item.id,startDate:today,endDate:tomorrow,purpose:'Repair a shelf'};
 async function request(cookie:string){const response=await call('/reservations','POST',input,cookie);expect(response.status).toBe(201);return (await response.json()).data.id as string;}
 const first=await request(a),second=await request(b),path=(id:string)=>'/reservations/'+id;
 expect((await call(path(first),'GET',undefined,outsider)).status).toBe(404);
 expect((await call(path(first)+'/approve','PATCH',{},a)).status).toBe(403);
 const approvals=await Promise.all([first,second].map(id=>call(path(id)+'/approve','PATCH',{},owner)));
 expect(approvals.map(r=>r.status).sort()).toEqual([200,409]);
 const winner=approvals[0]!.status===200?first:second,cookie=winner===first?a:b,loser=winner===first?second:first;
 const snapshot={condition:'GOOD',isFunctional:true,accessories:[]};
 const handovers=await Promise.all([1,2].map(()=>call(path(winner)+'/handover','PATCH',snapshot,owner)));expect(handovers.map(r=>r.status).sort()).toEqual([200,409]);
 const dashboard=await (await call('/dashboard','GET',undefined,owner)).json();expect(dashboard.data.summary.currentlyLending).toBe(1);
 expect((await call(path(winner)+'/initiate-return','PATCH',{},cookie)).status).toBe(200);
 expect((await call(path(winner)+'/confirm-return','PATCH',snapshot,owner)).status).toBe(200);
 expect((await call(path(loser)+'/approve','PATCH',{},owner)).status).toBe(409);
 const notices=await (await call('/notifications','GET',undefined,cookie)).json();expect(notices.data.length).toBeGreaterThan(0);
 const notification=notices.data[0].id;expect((await call('/notifications/'+notification+'/read','PATCH',{},outsider)).status).toBe(404);expect((await call('/notifications/'+notification+'/read','PATCH',{},cookie)).status).toBe(204);
 expect((await call(path(winner)+'/activities','GET',undefined,cookie)).status).toBe(200);
},90000);
