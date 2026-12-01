import { INTERVIEW_CATEGORY_OPTIONS, INTERVIEW_COMPANY_TYPE_OPTIONS } from "@/lib/board-policy/post-categories";
import { assertNoForbiddenPostFields } from "@/lib/board-policy/validation";

export type InterviewFields = { title: string; content: string; category: string; companyType: string; subject: string | null; department: string | null; employmentType: string | null; cohort: number | null };

export function interviewFields(body: Record<string, unknown>, current?: InterviewFields): InterviewFields {
  assertNoForbiddenPostFields(body);
  const text = (key: string, max: number, fallback: string | null): string | null => {
    const value = body[key] === undefined ? fallback : body[key];
    if (value === null) return null;
    if (typeof value !== "string" || value.trim().length > max) throw new Error("면접 후기 입력 형식을 확인해 주세요.");
    return value.trim() || null;
  };
  const title = text("title", 180, current?.title ?? null), content = text("content", 100000, current?.content ?? null);
  if (!title || title.length < 3 || !content) throw new Error("제목과 내용을 입력해 주세요.");
  const category = text("category", 80, current?.category ?? "research") ?? "research";
  const companyType = text("companyType", 80, current?.companyType ?? "securities-firm") ?? "securities-firm";
  if (!INTERVIEW_CATEGORY_OPTIONS.some(option => option.value === category) || !INTERVIEW_COMPANY_TYPE_OPTIONS.some(option => option.value === companyType)) throw new Error("직무 또는 회사 유형이 올바르지 않습니다.");
  const subject = text("subject", 160, current?.subject ?? (typeof body.company === "string" ? body.company : null));
  const department = text("department", 100, current?.department ?? null);
  const rawType = body.employmentType === undefined ? current?.employmentType ?? null : body.employmentType;
  const typeAliases: Record<string, string> = { intern: "intern", INTERN: "intern", "인턴": "intern", full: "full", FULL_TIME: "full", "정규직": "full" };
  const employmentType = rawType == null || rawType === "" ? null : typeof rawType === "string" ? typeAliases[rawType] : null;
  if (rawType != null && rawType !== "" && !employmentType) throw new Error("전형 유형이 올바르지 않습니다.");
  const cohort = body.cohort === undefined ? current?.cohort ?? null : body.cohort;
  if (cohort !== null && (typeof cohort !== "number" || !Number.isInteger(cohort) || cohort < 0 || cohort > 99)) throw new Error("기수가 올바르지 않습니다.");
  return { title, content, category, companyType, subject, department, employmentType: employmentType ?? null, cohort: cohort as number | null };
}
