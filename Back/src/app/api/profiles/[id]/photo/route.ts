import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getPhotoAccess } from "@/lib/integration/profile-photo";
import { objectBodyToResponseBody } from "@/lib/storage/object-storage";
import { readProfilePhotoBody } from "@/lib/storage/profile-storage";

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({ok:false,message:"사진을 찾을 수 없습니다."},{status:404,headers:{"Cache-Control":"no-store"}});const actor=await getSessionUser();const key=await getPhotoAccess(id,actor?{id:actor.id,role:actor.role}:null);if(!key)return NextResponse.json({ok:false,message:"사진을 찾을 수 없습니다."},{status:404,headers:{"Cache-Control":"no-store"}});try{const body=await readProfilePhotoBody(key);return new Response(objectBodyToResponseBody(body),{headers:{"Content-Type":"image/jpeg","Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff"}});}catch{return NextResponse.json({ok:false,message:"사진을 찾을 수 없습니다."},{status:404,headers:{"Cache-Control":"no-store"}});}}
