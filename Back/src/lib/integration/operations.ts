import { claimUnlinkedProfile } from "@/lib/integration/profile-claim";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { query, transaction } from "@/lib/db/postgres";
import { hashPassword } from "@/lib/auth/password";

export async function createResetRequest(loginId:string,email:string,token:string) {
  const account=await query<{id:string}>("SELECT id FROM users WHERE lower(login_id)=lower($1) AND lower(email)=lower($2) AND deleted_at IS NULL",[loginId,email]);
  if (!account.length) return null;
  const id=randomUUID(), now=new Date(), hash=createHash("sha256").update(token).digest("hex");
  await query("INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at,created_at) VALUES($1,$2,$3,$4,$5)",[id,account[0].id,hash,new Date(now.getTime()+30*60_000).toISOString(),now.toISOString()]);
  return account[0].id;
}
export function createResetToken():string { return randomBytes(32).toString("base64url"); }
export async function completePasswordReset(token:string,password:string) {
  const tokenHash=createHash("sha256").update(token).digest("hex"), now=new Date().toISOString();
  const changed=await transaction(async client=>{
    const locked=await client.query<{id:string;user_id:string}>("SELECT id,user_id FROM password_reset_tokens WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>$2 FOR UPDATE",[tokenHash,now]);
    if(!locked.rows[0])return false;
    const user=locked.rows[0];
    const used=await client.query("UPDATE password_reset_tokens SET consumed_at=$2 WHERE id=$1 AND consumed_at IS NULL RETURNING id",[user.id,now]);
    if(used.rows.length!==1)return false;
    const updated=await client.query("UPDATE users SET password_hash=$2,failed_login_count=0,locked_until=NULL,session_version=session_version+1,updated_at=$3 WHERE id=$1 AND deleted_at IS NULL RETURNING id",[user.user_id,hashPassword(password),now]);
    if(updated.rows.length!==1)throw new Error("user not found");
    await client.query("UPDATE password_reset_tokens SET consumed_at=$2 WHERE user_id=$1 AND consumed_at IS NULL",[user.user_id,now]);
    await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'PASSWORD_RESET_COMPLETED','user',$1,'{}'::jsonb,$2)",[user.user_id,now]);
    return true;
  });
  return changed;
}
export async function approveApplicant(actorId:string,userId:string){
 const now=new Date().toISOString();
 return transaction(async client=>{
  const found=await client.query<{role:string;approved_at:string|null;signup_public_consent_at:string|null}>("SELECT role,approved_at,signup_public_consent_at FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[userId]);
  if(!found.rows[0])throw new Error("user not found");
  const current=found.rows[0];
  if(current.role!=="ADMIN")await client.query("UPDATE users SET role='MEMBER',approved_at=$2,approved_by=$3,rejected_at=NULL,rejected_by=NULL,rejection_reason=NULL,updated_at=$2 WHERE id=$1",[userId,now,actorId]);
  const ownedBeforeClaim=await client.query<{id:string}>("SELECT id FROM member_profiles WHERE user_id=$1 LIMIT 1",[userId]);
  await claimUnlinkedProfile((sql,values)=>client.query(sql,values).then(r=>r.rows as Array<Record<string,unknown>>),userId);
  await client.query("INSERT INTO member_profiles(id,user_id,name,cohort,team,created_at,updated_at) SELECT $2,id,name,cohort,team,$3,$3 FROM users WHERE id=$1 ON CONFLICT(user_id) DO NOTHING",[userId,randomUUID(),now]);
  if(!ownedBeforeClaim.rows.length&&current.signup_public_consent_at){
   await client.query("UPDATE member_profiles SET public_consent_at=COALESCE(public_consent_at,$2),updated_at=$3 WHERE user_id=$1 AND deleted_at IS NULL",[userId,current.signup_public_consent_at,now]);
  }
  await client.query("UPDATE users SET signup_public_consent_at=NULL WHERE id=$1",[userId]);
  await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'USER_APPROVED','user',$2,'{}'::jsonb,$3)",[actorId,userId,now]);
  return {id:userId,role:current.role==="ADMIN"?"ADMIN":"MEMBER",approvedAt:current.role==="ADMIN"?current.approved_at:now};
 });
}
export async function rejectApplicant(actorId:string,userId:string,reason:string|null){const now=new Date().toISOString();return transaction(async client=>{const found=await client.query<{role:string;login_id:string;name:string}>("SELECT role,login_id,name FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[userId]);if(!found.rows[0])throw new Error("user not found");if(found.rows[0].role==="ADMIN")throw new Error("admin cannot be rejected");const safeReason=reason?.trim().slice(0,500)||"관리자 반려";await client.query("DELETE FROM password_reset_tokens WHERE user_id=$1",[userId]);await client.query("DELETE FROM member_profiles WHERE user_id=$1",[userId]);await client.query("DELETE FROM users WHERE id=$1",[userId]);await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'USER_REJECTED','user',$2,jsonb_build_object('reason',$3::text,'deleted',true),$4)",[actorId,userId,safeReason,now]);return {id:userId,deleted:true,rejectedAt:now};});}
export async function expelMember(actorId:string,userId:string){
  const now=new Date().toISOString();
  return transaction(async client=>{
    const found=await client.query<{id:string;role:string;login_id:string;name:string}>("SELECT id,role,login_id,name FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[userId]);
    if(!found.rows[0])throw new Error("user not found");
    if(userId===actorId)throw new Error("cannot expel self");
    if(found.rows[0].role==="ADMIN")throw new Error("cannot expel admin");
    await client.query("DELETE FROM password_reset_tokens WHERE user_id=$1",[userId]);
    await client.query("DELETE FROM member_profiles WHERE user_id=$1",[userId]);
    await client.query("DELETE FROM users WHERE id=$1",[userId]);
    await client.query("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(gen_random_uuid()::text,$1,'USER_EXPELLED','user',$2,jsonb_build_object('loginId',$3::text,'name',$4::text,'previousRole',$5::text),$6)",[actorId,userId,found.rows[0].login_id,found.rows[0].name,found.rows[0].role,now]);
    return {id:userId,deleted:true,expelledAt:now};
  });
}
export async function sendConfiguredMail(to:string,subject:string,textBody:string):Promise<boolean> {
  if(process.env.NODE_ENV==="test")return false;
  const key=process.env.RESEND_API_KEY?.trim(),from=process.env.MAIL_FROM?.trim();
  if(!key||!from){console.error("Mail transport is not configured");return false;}
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:`Bearer ${key}`,"content-type":"application/json"},body:JSON.stringify({from,to,subject,text:textBody})});
  return response.ok;
}
