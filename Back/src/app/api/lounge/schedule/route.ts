import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { query } from "@/lib/db/postgres";

type EventRow={id:string;title:string;description:string|null;startsAt:string;endsAt:string|null;scope:string;sourcePostId:string|null;recurrence:string|null};
function seoulParts(iso:string){const date=new Date(new Date(iso).getTime()+9*60*60_000);return {year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate(),hour:date.getUTCHours(),minute:date.getUTCMinutes()};}
function seoulIso(year:number,month:number,day:number,hour:number,minute:number){return new Date(Date.UTC(year,month-1,day,hour-9,minute)).toISOString();}
function dateKey(year:number,month:number,day:number){return `${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;}

export async function GET(request:Request){
 const actor=await getSessionUser();if(!actor||!hasRoleAtLeast(actor.role,"MEMBER"))return NextResponse.json({ok:false,message:"회원 전용입니다."},{status:401});
 const url=new URL(request.url),month=url.searchParams.get("month")??new Date().toISOString().slice(0,7),scope=url.searchParams.get("scope");
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return NextResponse.json({ok:false,message:"월 형식이 올바르지 않습니다."},{status:400});
 if(scope&&!['ALL','RESEARCH','IBD','QUANT','DERIVATIVES'].includes(scope))return NextResponse.json({ok:false,message:"일정 범위가 올바르지 않습니다."},{status:400});
 const [year,monthNumber]=month.split("-").map(Number),monthStart=dateKey(year,monthNumber,1),lastDay=new Date(Date.UTC(year,monthNumber,0)).getUTCDate(),monthEnd=dateKey(year,monthNumber,lastDay),from=new Date(Date.UTC(year,monthNumber-1,1)-9*60*60_000).toISOString(),until=new Date(Date.UTC(year,monthNumber,1)-9*60*60_000).toISOString();
 const scopeSql=scope&&scope!=="ALL"?" AND scope=$3":"",baseValues:unknown[]=[from,until];if(scope&&scope!=="ALL")baseValues.push(scope);
 const events=await query<EventRow>(`SELECT id,title,description,starts_at AS "startsAt",ends_at AS "endsAt",scope,source_post_id AS "sourcePostId",recurrence FROM schedule_events WHERE deleted_at IS NULL AND recurrence IS NULL AND starts_at >= $1 AND starts_at < $2${scopeSql} ORDER BY starts_at LIMIT 400`,baseValues);
 const recurrentValues:unknown[]=[until];if(scope&&scope!=="ALL")recurrentValues.push(scope);
 const recurrentScope=scope&&scope!=="ALL"?" AND scope=$2":"";
 const recurrent=await query<EventRow>(`SELECT id,title,description,starts_at AS "startsAt",ends_at AS "endsAt",scope,source_post_id AS "sourcePostId",recurrence FROM schedule_events WHERE deleted_at IS NULL AND recurrence='WEEKLY_MON_THU' AND starts_at < $1${recurrentScope} ORDER BY starts_at LIMIT 200`,recurrentValues);
 const output:Record<string,unknown>[]=[...events];
 const skipValue=(await query<{value:unknown}>("SELECT value FROM site_settings WHERE key='schedule_skips'")).at(0)?.value,skips=new Set(Array.isArray(skipValue)?skipValue.filter((x):x is string=>typeof x==="string"):[]);   // 정기 세션에서 하루만 지운 날짜
 for(const event of recurrent){const initial=seoulParts(event.startsAt),initialKey=dateKey(initial.year,initial.month,initial.day);const duration=event.endsAt?Math.max(0,new Date(event.endsAt).getTime()-new Date(event.startsAt).getTime()):0;for(let day=1;day<=lastDay;day++){const key=dateKey(year,monthNumber,day),weekday=new Date(Date.UTC(year,monthNumber-1,day)).getUTCDay();if(key<initialKey||(weekday!==1&&weekday!==4)||skips.has(`${event.id}|${key}`))continue;const startsAt=seoulIso(year,monthNumber,day,initial.hour,initial.minute);output.push({id:`recurring-${event.id}-${key}`,baseId:event.id,title:event.title,description:event.description,startsAt,endsAt:duration?new Date(new Date(startsAt).getTime()+duration).toISOString():null,scope:event.scope,sourcePostId:event.sourcePostId,recurrence:event.recurrence,recurring:true});}}
 const configured=(await query<{value:{enabled?:boolean;rule?:string;time?:string;scope?:string;title?:string;startDate?:string;endDate?:string}}>("SELECT value FROM site_settings WHERE key='schedule_recurring'")).at(0)?.value;
 if(configured?.enabled&&configured.rule==="WEEKLY_MON_THU"&&configured.startDate&&configured.endDate&&configured.endDate>=monthStart&&configured.startDate<=monthEnd){const [hour,minute]=(configured.time??"19:00").split(":").map(Number),configuredScope=configured.scope??"ALL";if(Number.isInteger(hour)&&hour>=0&&hour<24&&Number.isInteger(minute)&&minute>=0&&minute<60&&(!scope||scope==="ALL"||scope===configuredScope)){for(let day=1;day<=lastDay;day++){const key=dateKey(year,monthNumber,day),weekday=new Date(Date.UTC(year,monthNumber-1,day)).getUTCDay();if(key>=configured.startDate&&key<=configured.endDate&&(weekday===1||weekday===4)&&!skips.has(`site|${key}`)){const startsAt=seoulIso(year,monthNumber,day,hour,minute);output.push({id:`site-recurring-${key}`,siteRecurring:true,title:configured.title??"정기 세션",description:null,startsAt,endsAt:null,scope:configuredScope,sourcePostId:null,recurrence:"WEEKLY_MON_THU",recurring:true});}}}}
 const unique=new Map<string,Record<string,unknown>>();for(const event of output){const key=`${event.startsAt}|${event.scope}|${event.title}`;if(!unique.has(key))unique.set(key,event);}return NextResponse.json({ok:true,events:[...unique.values()].sort((a,b)=>String(a.startsAt).localeCompare(String(b.startsAt)))});
}
