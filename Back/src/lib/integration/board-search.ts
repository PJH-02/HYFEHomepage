import { query } from "@/lib/db/postgres";
import { mapCaseRow, mapInterviewRow } from "@/lib/integration/frontend-mapper";

export async function searchProtectedBoard(board: "INTERVIEW_REVIEW" | "CASE_STUDY", request: Request) {
  const params = new URL(request.url).searchParams;
  const integer = (key: string, fallback: number, max: number) => {
    const value = Number(params.get(key) || fallback);
    return Number.isFinite(value) ? Math.max(1, Math.min(max, Math.floor(value))) : fallback;
  };
  const page = integer("page", 1, 10000), pageSize = integer("pageSize", 12, 100);
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const scope = ({ t: "title", b: "body", tb: "title_body", ta: "title_author", a: "author" } as Record<string, string>)[params.get("scope") ?? ""] ?? params.get("scope") ?? "title_body";
  const values: unknown[] = [board];
  const filters = ["p.board_type=$1", "p.deleted_at IS NULL"];
  if (q) {
    values.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    const placeholder = `$${values.length}`;
    const title = `(p.title ILIKE ${placeholder} OR COALESCE(p.subject,'') ILIKE ${placeholder} OR COALESCE(p.department,'') ILIKE ${placeholder})`;
    const body = `p.content ILIKE ${placeholder}`;
    const author = board === "CASE_STUDY" ? `COALESCE(p.presenters::text,'') ILIKE ${placeholder}` : `COALESCE(u.name,'') ILIKE ${placeholder}`;
    filters.push(scope === "author" ? author : scope === "title_author" ? `(${title} OR ${author})` : scope === "title" ? title : scope === "body" ? body : `(${title} OR ${body})`);
  }
  const type = params.get("type");
  if (board === "INTERVIEW_REVIEW" && (type === "intern" || type === "full")) {
    values.push(type === "intern" ? ["intern", "INTERN", "인턴"] : ["full", "FULL_TIME", "정규직"]);
    filters.push(`p.employment_type=ANY($${values.length}::text[])`);
  }
  const from = `FROM posts p LEFT JOIN users u ON u.id=p.author_id WHERE ${filters.join(" AND ")}`;
  const total = Number((await query<{ total: number }>(`SELECT count(*)::int AS total ${from}`, values))[0]?.total ?? 0);
  const listValues = [...values];
  let snippet = "''::text";
  if (q && board !== "CASE_STUDY") {
    listValues.push(q);
    snippet = `substring(p.content FROM GREATEST(1,strpos(lower(p.content),lower($${listValues.length}::text))-100) FOR 360)`;
  }
  listValues.push(pageSize, (page - 1) * pageSize);
  const contentColumn = board === "CASE_STUDY" ? "''::text" : snippet;
  const bodyMatch = board === "CASE_STUDY" && q && scope !== "title" && scope !== "author" && scope !== "title_author" ? "p.content ILIKE $2" : "false";
  // Case Study 목록 오른쪽 첨부파일 버튼용: 첫 번째 첨부파일
  const fileColumn = board === "CASE_STUDY" ? `(SELECT a.id FROM attachments a WHERE a.post_id=p.id AND a.deleted_at IS NULL ORDER BY a.created_at,a.id LIMIT 1)` : "NULL";
  const posts = await query(`SELECT p.id,p.title,p.category,p.subject,p.company_type AS "companyType",p.department,p.employment_type AS "employmentType",p.cohort,p.presenters,p.event_date AS "eventDate",p.author_id AS "authorId",u.name AS "authorName",p.created_at AS "createdAt",${contentColumn} AS content,${snippet} AS snippet,${bodyMatch} AS "bodyMatch",${fileColumn} AS "attachmentId" ${from} ORDER BY p.created_at DESC,p.id LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`, listValues);
  return { ok: true, posts, records: posts.map(board === "CASE_STUDY" ? mapCaseRow : mapInterviewRow), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
