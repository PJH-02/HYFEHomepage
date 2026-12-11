import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth/csrf";
import { query } from "@/lib/db/postgres";
import { consumeRateLimit } from "@/lib/integration/repository";
import { normalizeRecruiting } from "@/lib/integration/recruiting";
import { validateApplicationFields, validateApplicationPdf, validateApplicationPhoto } from "@/lib/recruiting/applications";
import { writeObject } from "@/lib/storage/object-storage";

// 비회원 지원서 제출 (로그인 없이). 모집 중(OPEN)일 때만 받는다. 열람은 관리자 API에서만.
export async function POST(request: Request) {
  const csrf = rejectCrossOriginMutation(request);
  if (csrf) return csrf;
  const settings = normalizeRecruiting((await query<{ value: Record<string, unknown> }>("SELECT value FROM site_settings WHERE key='recruiting'"))[0]?.value);
  if (settings.status !== "OPEN") return NextResponse.json({ ok: false, message: "지금은 모집 기간이 아닙니다. 모집이 시작되면 지원할 수 있습니다." }, { status: 403 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await consumeRateLimit(`apply:${ip}`, 5, 10 * 60_000))) return NextResponse.json({ ok: false, message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, { status: 429 });
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ ok: false, message: "요청 형식이 올바르지 않습니다. 파일이 너무 크면 4MB 이하로 줄여 주세요." }, { status: 400 }); }
  const fields = validateApplicationFields(form);
  if (!fields.ok) return NextResponse.json({ ok: false, message: fields.message }, { status: 400 });
  const file = form.get("file");
  const shallow = validateApplicationPdf(file);
  if (!shallow.ok) return NextResponse.json({ ok: false, message: shallow.message }, { status: 400 });
  const bytes = new Uint8Array(await (file as File).arrayBuffer());
  const deep = validateApplicationPdf(file, bytes);
  if (!deep.ok) return NextResponse.json({ ok: false, message: deep.message }, { status: 400 });
  const photo = form.get("photo");
  const photoCheck = validateApplicationPhoto(photo);
  if (!photoCheck.ok) return NextResponse.json({ ok: false, message: photoCheck.message }, { status: 400 });
  const photoBytes = new Uint8Array(await (photo as File).arrayBuffer());
  const photoDeep = validateApplicationPhoto(photo, photoBytes);
  if (!photoDeep.ok) return NextResponse.json({ ok: false, message: photoDeep.message }, { status: 400 });
  let photoJpeg: Uint8Array;
  try {
    // 다시 JPEG로 저장: 이미지가 아닌 내용 · 위치 정보(EXIF)를 지움
    const sharp = (await import("sharp")).default;
    photoJpeg = new Uint8Array(await sharp(Buffer.from(photoBytes), { limitInputPixels: 40_000_000 }).rotate().resize(600, 800, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer());
  } catch {
    return NextResponse.json({ ok: false, message: "사진 파일을 읽지 못했습니다. JPG · PNG로 다시 올려 주세요." }, { status: 400 });
  }
  const v = fields.value;
  const duplicate = await query("SELECT id FROM recruitment_applications WHERE cohort=$1 AND lower(email)=$2 AND deleted_at IS NULL", [settings.cohort, v.email]);
  if (duplicate.length) return NextResponse.json({ ok: false, message: "이 이메일로 이미 지원서를 제출했습니다. 수정이 필요하면 hanyanghyfe@naver.com으로 연락해 주세요." }, { status: 409 });
  const id = randomUUID(), now = new Date().toISOString();
  const key = `applications/${settings.cohort}/${id}.pdf`;
  const photoKey = `applications/${settings.cohort}/${id}-photo.jpg`;
  try {
    await writeObject("private", key, bytes);
    await writeObject("private", photoKey, photoJpeg);
    await query(
      "INSERT INTO recruitment_applications(id,cohort,name,email,phone,department,student_year,team,file_key,file_name,file_size,privacy_consent_at,created_at,birth_date,gender,grade,student_no,double_major,high_school,military,career_goal,graduation_expected,photo_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)",
      [id, settings.cohort, v.name, v.email, v.phone, v.department, v.studentYear, v.team, key, (file as File).name.slice(0, 200), bytes.byteLength, now, v.birthDate, v.gender, v.grade, v.studentNo, v.doubleMajor, v.highSchool, v.military, v.careerGoal, v.graduationExpected, photoKey],
    );
  } catch (error) {
    const unique = /unique|duplicate/i.test((error as Error).message);
    return NextResponse.json({ ok: false, message: unique ? "이 이메일로 이미 지원서를 제출했습니다." : "지원서를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: unique ? 409 : 500 });
  }
  return NextResponse.json({ ok: true, message: "지원서를 제출했습니다. 결과는 입력한 연락처로 안내합니다." }, { status: 201 });
}
