export type Person={id:string;name:string;avatarUrl:string|null};
export type User=Person&{email:string;communityId:string|null;bio:string};
export type Item={id:string;title:string;description:string;category:string;condition:string;imageUrls:string[];usageInstructions:string;pickupInstructions?:string;maxBorrowDays:number;listingStatus:string;currentlyCheckedOut:boolean;acceptingRequests:boolean;owner:Person;isOwner:boolean};
export type Reservation={id:string;status:string;startDate:string;endDate:string;purpose:string;borrowerNote:string;item:Pick<Item,'id'|'title'|'imageUrls'|'pickupInstructions'>|null;owner:Person|null;borrower:Person|null;isOverdue:boolean;permittedActions:string[]};
export type Page<T>={data:T[];pagination:{page:number;totalPages:number;total:number;limit:number}};
export type Activity={id:string;action:string;createdAt:string;reservationId?:string};
export type Notice={id:string;title:string;message:string;isRead:boolean;relatedReservationId:string|null;createdAt:string};
export type DashboardRow={id:string;itemTitle:string;status:string;startDate:string;endDate:string;isOverdue:boolean};
export type Dashboard={summary:Record<string,number>;needsAttention:DashboardRow[];upcomingPickups:DashboardRow[];upcomingReturns:DashboardRow[];currentBorrowing:DashboardRow[];currentLending:DashboardRow[];recentActivity:Activity[]};
export class ApiError extends Error{constructor(public status:number,message:string){super(message)}}
let onUnauthorized:(()=>void)|undefined;
export function setUnauthorizedHandler(handler:(()=>void)|undefined){onUnauthorized=handler;}
export async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{const res=await fetch('/api/v1'+path,{method,credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(res.status===401&&path!=='/auth/login'&&path!=='/auth/register')onUnauthorized?.();if(res.status===204)return undefined as T;const payload=await res.json();if(!res.ok)throw new ApiError(res.status,[payload.error?.message,...(payload.error?.details??[]).map((x:{field:string;message:string})=>`${x.field}: ${x.message}`)].filter(Boolean).join(' · ')||'Request failed');return payload as T;}
export async function data<T>(path:string,method='GET',body?:unknown){return (await request<{data:T}>(path,method,body)).data;}
export const categories=['POWER_TOOLS','HAND_TOOLS','GARDENING','CLEANING','KITCHEN','HOUSEHOLD','OUTDOOR','OTHER'];
export const conditions=['LIKE_NEW','GOOD','FAIR','NEEDS_REPAIR'];
export const label=(s:string)=>s.toLowerCase().replaceAll('_',' ').replaceAll('-',' ').replace(/^./,x=>x.toUpperCase());
export function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function addDays(date:string,n:number){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
