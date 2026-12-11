import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { readLocalObject, resolveStoragePath } from "@/lib/storage/local-storage";
import { shouldUseBlobStorage } from "@/lib/storage/object-storage";
import type { ObjectBody } from "@/lib/storage/object-storage";

const MAX_BYTES=2*1024*1024;
export function validImageSignature(bytes:Uint8Array,mime:string,filename:string):boolean {
 const ext=filename.toLowerCase().split(".").pop();
 if(ext!=="jpg"&&ext!=="jpeg"&&ext!=="png"&&ext!=="webp")return false;
 const b=bytes;
 if(mime==="image/jpeg")return (ext==="jpg"||ext==="jpeg")&&b.length>3&&b[0]===0xff&&b[1]===0xd8&&b[b.length-2]===0xff&&b[b.length-1]===0xd9;
 if(mime==="image/png")return ext==="png"&&b.length>=8&&b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47&&b[4]===0x0d&&b[5]===0x0a&&b[6]===0x1a&&b[7]===0x0a;
 if(mime==="image/webp")return ext==="webp"&&b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
 return false;
}
export async function validateAndReencodePhoto(file:File):Promise<Buffer>{
 if(file.size<1||file.size>MAX_BYTES)throw new Error("사진은 2MB 이하로 업로드해 주세요.");
 const input=Buffer.from(await file.arrayBuffer());
 if(!validImageSignature(input,file.type,file.name))throw new Error("JPG, PNG, WebP 사진만 업로드할 수 있습니다.");
 try {
  const sharp=(await import("sharp")).default;
  return await sharp(input,{limitInputPixels:16_000_000,failOn:"error"}).rotate().resize(900,1200,{fit:"contain",position:"centre",background:{r:244,g:246,b:249,alpha:1},withoutEnlargement:false}).jpeg({quality:84,mozjpeg:true}).toBuffer();
 } catch { throw new Error("이미지 파일이 손상되었거나 처리할 수 없습니다."); }
}
export async function saveProfilePhoto(profileId:string,contents:Buffer):Promise<string>{const key=`profiles/${profileId}/${randomUUID()}.jpg`;if(shouldUseBlobStorage()){const {put}=await import("@vercel/blob");await put(key,contents,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"image/jpeg"});}else{const {writeLocalObject}=await import("@/lib/storage/local-storage");await writeLocalObject("private",key,contents);}return key;}
export async function readProfilePhotoBody(key:string):Promise<ObjectBody>{if(!/^profiles\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(key))throw new Error("invalid profile photo key");if(!shouldUseBlobStorage())return readLocalObject("private",key);const {get}=await import("@vercel/blob");const found=await get(key,{access:"private",useCache:false});if(!found||found.statusCode!==200||!found.stream)throw new Error("photo not found");return found.stream;}
export async function deleteProfilePhoto(key:string):Promise<void>{if(!/^profiles\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(key))return;if(shouldUseBlobStorage()){const {del}=await import("@vercel/blob");await del(key);}else await rm(resolveStoragePath("private",key),{force:true});}
