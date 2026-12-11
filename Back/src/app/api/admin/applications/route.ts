import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { query } from "@/lib/db/postgres";

// 지원서 목록: 관리자만
export async function GET() {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ ok: false, message: "로그인이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return NextResponse.json({ ok: false, message: "접근 권한이 없습니다." }, { status: 403 });
  const applications = await query(
    "SELECT id,cohort,name,email,phone,department,student_year AS \"studentYear\",team,file_name AS \"fileName\",file_size AS \"fileSize\",created_at AS \"createdAt\",birth_date AS \"birthDate\",gender,grade,student_no AS \"studentNo\",double_major AS \"doubleMajor\",high_school AS \"highSchool\",military,career_goal AS \"careerGoal\",graduation_expected AS \"graduationExpected\",(photo_key IS NOT NULL) AS \"hasPhoto\" FROM recruitment_applications WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 1000",
  );
  return NextResponse.json({ ok: true, applications }, { headers: { "Cache-Control": "no-store" } });
}
