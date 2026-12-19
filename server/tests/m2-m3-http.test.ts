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
it('auth, isolation, listing lifecycle and private fields',async()=>{
 expect((await call('/auth/me')).status).toBe(401);
 expect((await call('/auth/register','POST',{name:'Test User',email:'x@example.com',password:'test-password-123'},'',false)).status).toBe(403);
 const owner=await register('owner@example.com','synthetic-invite-one'), peer=await register('peer@example.com','synthetic-invite-one'), outsider=await register('other@example.com','synthetic-invite-two');
 expect((await call('/auth/login','POST',{email:'owner@example.com',password:'wrong'})).status).toBe(401);
 expect((await call('/auth/login','POST',{email:'owner@example.com',password:'test-password-123'})).status).toBe(200);
 expect((await call('/communities/join','POST',{inviteCode:'synthetic-invite-two'},owner)).status).toBe(409);
 const input={title:'Electric drill',description:'A useful electric drill',category:'POWER_TOOLS',condition:'GOOD',pickupInstructions:'Private location',imageUrls:['/images/items/cordless-drill.webp']};
 expect((await call('/items','POST',{...input,ownerId:'fake'},owner)).status).toBe(400);
 expect((await call('/items','POST',{...input,imageUrls:['/images/items/../secret.webp']},owner)).status).toBe(400);
 const created=await call('/items','POST',input,owner);expect(created.status).toBe(201);const {data}=await created.json();const path='/items/'+data.id;
 expect((await call(path,'GET',undefined,outsider)).status).toBe(404);
 const publicItem=await (await call(path,'GET',undefined,peer)).json();expect(publicItem.data).not.toHaveProperty('pickupInstructions');expect(publicItem.data.owner).not.toHaveProperty('email');expect(publicItem.data).not.toHaveProperty('currentLoanId');
 expect(publicItem.data.imageUrls).toEqual(['/images/items/cordless-drill.webp']);
 expect((await call(path,'PATCH',{title:'Changed'},peer)).status).toBe(403);
 expect((await (await call('/items?search=drill','GET',undefined,peer)).json()).pagination.total).toBe(1);
 expect((await call(path+'/pause','PATCH',{},owner)).status).toBe(200);expect((await call(path,'GET',undefined,peer)).status).toBe(404);
 expect((await call(path+'/resume','PATCH',{},owner)).status).toBe(200);
 expect((await call(path+'/archive','PATCH',{},owner)).status).toBe(200);expect((await call(path+'/resume','PATCH',{},owner)).status).toBe(409);
 expect((await call('/auth/logout','POST',{},owner)).headers.get('set-cookie')).toContain('sharenest_session=;');
},90000);
