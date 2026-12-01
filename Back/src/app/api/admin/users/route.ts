import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { hasRoleAtLeast } from "@/lib/authorization/roles";
import { query } from "@/lib/db/postgres";

export async function GET(){const actor=await getSessionUser();if(!actor)return NextResponse.json({ok:false,message:"로그인이 필요합니다."},{status:401});if(!hasRoleAtLeast(actor.role,"ADMIN"))return NextResponse.json({ok:false,message:"접근 권한이 없습니다."},{status:403});const users=await query("SELECT id,login_id AS \"loginId\",name,role,cohort,team,created_at AS \"createdAt\",approved_at AS \"approvedAt\",rejected_at AS \"rejectedAt\",rejection_reason AS \"rejectionReason\" FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 1000");return NextResponse.json({ok:true,users});}
