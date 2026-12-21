import { randomUUID } from "node:crypto";
import { canViewReportPost, isReportBoardType, type MemberContentViewer } from "@/lib/authorization/member-content";
import { TEAM_BOARD_TYPES, canReadBoard, getBoardPolicy, isTeamBoardType, type BoardType } from "@/lib/board-policy/board-policy";
import { defaultCategoryForBoard } from "@/lib/board-policy/post-categories";
import { assertNoForbiddenPostFields } from "@/lib/board-policy/validation";
import { canEditPost, hasRoleAtLeast, type Role } from "@/lib/authorization/roles";
import { appendAuditLog } from "@/lib/db/audit";
import { query, transaction } from "@/lib/db/postgres";
import {
  rowToAttachment,
  rowToPost,
  toNumber,
  type AttachmentRow,
  type NumericValue,
  type PostRow,
} from "@/lib/db/rows";
import type { AttachmentRecord, PostRecord, PostVisibility } from "@/lib/db/schema";
import { sanitizeFilename, validateUpload } from "@/lib/storage/upload-validation";
import { writeObject } from "@/lib/storage/object-storage";

const now = () => new Date().toISOString();

const TEAM_BOARD_SQL = "('TEAM_IB_OUTPUT', 'TEAM_RESEARCH_OUTPUT', 'TEAM_DERIVATIVES_OUTPUT', 'TEAM_QUANT_OUTPUT')";

const EFFECTIVE_BOARD_TYPE_SQL = `(CASE WHEN board_type IN ${TEAM_BOARD_SQL} AND category = 'notice' THEN 'MEMBER_NOTICE' ELSE board_type END)`;

const EFFECTIVE_VISIBILITY_SQL = `(CASE
  WHEN board_type IN ${TEAM_BOARD_SQL} AND category = 'notice' THEN 'PRIVATE'
  WHEN visibility IS NOT NULL THEN visibility
  WHEN board_type IN ${TEAM_BOARD_SQL} AND category = 'session-material' THEN 'PUBLIC'
  WHEN board_type IN ('PUBLIC_REPORT', 'RECRUIT_MATERIAL') THEN 'PUBLIC'
  ELSE 'PRIVATE'
END)`;

const EFFECTIVE_CATEGORY_SQL = `(CASE
  WHEN board_type IN ${TEAM_BOARD_SQL} AND category = 'notice' THEN 'general'
  ELSE COALESCE(category, CASE ${EFFECTIVE_BOARD_TYPE_SQL}
    WHEN 'PUBLIC_REPORT' THEN 'corporate'
    WHEN 'RECRUIT_MATERIAL' THEN 'guide'
    WHEN 'INTERVIEW_REVIEW' THEN 'research'
    WHEN 'MEMBER_NOTICE' THEN 'general'
    ELSE 'session-material'
  END)
END)`;

type Actor = { id: string; role: Role };

export type PostListOptions = {
  category?: string | null;
  companyType?: string | null;
  visibility?: PostVisibility | null;
  q?: string | null;
};

export type PaginatedPostList = {
  posts: PostRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

class Where {
  readonly clauses: string[] = [];
  readonly params: unknown[] = [];

  add(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  and(clause: string): void {
    this.clauses.push(clause);
  }

  sql(): string {
    return this.clauses.join(" AND ");
  }
}

function addCommonFilters(where: Where, options: PostListOptions, categoryExpression: string): void {
  const category = options.category?.trim() || "";
  if (category) where.and(`${categoryExpression} = ${where.add(category)}`);

  const companyType = options.companyType?.trim() || "";
  if (companyType) where.and(`company_type = ${where.add(companyType)}`);

  if (options.visibility) where.and(`${EFFECTIVE_VISIBILITY_SQL} = ${where.add(options.visibility)}`);

  const search = options.q?.trim() || "";
  if (search) {
    where.and(
      `POSITION(LOWER(${where.add(search)}) IN LOWER(CONCAT_WS(' ', title, content, COALESCE(${categoryExpression}, ''), COALESCE(company_type, '')))) > 0`,
    );
  }
}

async function selectPosts(where: Where): Promise<PostRecord[]> {
  const rows = await query<PostRow>(`SELECT * FROM posts WHERE ${where.sql()} ORDER BY created_at DESC, id ASC`, where.params);
  return rows.map(rowToPost);
}

async function selectPaginatedPosts(
  where: Where,
  page = 1,
  pageSize = 8,
): Promise<PaginatedPostList> {
  const countRows = await query<{ total: NumericValue }>(`SELECT COUNT(*) AS total FROM posts WHERE ${where.sql()}`, where.params);
  const total = toNumber(countRows[0]?.total ?? 0) ?? 0;
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const limit = where.add(safePageSize);
  const offset = where.add((safePage - 1) * safePageSize);
  const rows = await query<PostRow>(
    `SELECT * FROM posts WHERE ${where.sql()} ORDER BY created_at DESC, id ASC LIMIT ${limit} OFFSET ${offset}`,
    where.params,
  );
  return {
    posts: rows.map(rowToPost),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}

function defaultVisibilityForBoard(boardType: BoardType): PostVisibility {
  return boardType === "PUBLIC_REPORT" || boardType === "RECRUIT_MATERIAL" ? "PUBLIC" : "PRIVATE";
}

function normalizeVisibility(boardType: BoardType, value: unknown): PostVisibility {
  if (!isTeamBoardType(boardType)) return defaultVisibilityForBoard(boardType);
  return value === "PUBLIC" ? "PUBLIC" : "PRIVATE";
}

function normalizeCompanyType(boardType: BoardType, value: unknown): string | null {
  if (boardType !== "INTERVIEW_REVIEW") return null;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function boardWhere(boardTypes: BoardType[]): Where {
  const where = new Where();
  where.and("deleted_at IS NULL");
  where.and(`${EFFECTIVE_BOARD_TYPE_SQL} = ANY(${where.add(boardTypes)}::text[])`);
  return where;
}

export async function listPosts(boardType: BoardType, options: PostListOptions = {}): Promise<PostRecord[]> {
  const where = new Where();
  where.and("deleted_at IS NULL");
  where.and(`${EFFECTIVE_BOARD_TYPE_SQL} = ${where.add(boardType)}`);
  addCommonFilters(where, options, EFFECTIVE_CATEGORY_SQL);
  return selectPosts(where);
}

export async function listPostsByBoards(boardTypes: BoardType[], options: PostListOptions = {}): Promise<PostRecord[]> {
  const where = boardWhere(boardTypes);
  addCommonFilters(where, options, EFFECTIVE_CATEGORY_SQL);
  return selectPosts(where);
}

export async function listPublicReportPosts(options: PostListOptions = {}): Promise<PostRecord[]> {
  const where = new Where();
  where.and("deleted_at IS NULL");
  where.and(
    `((board_type = 'PUBLIC_REPORT' AND ${EFFECTIVE_VISIBILITY_SQL} = 'PUBLIC') OR (board_type IN ${TEAM_BOARD_SQL} AND category IS DISTINCT FROM 'notice' AND ${EFFECTIVE_VISIBILITY_SQL} = 'PUBLIC'))`,
  );
  const reportCategory = `(CASE WHEN board_type = 'PUBLIC_REPORT' THEN ${EFFECTIVE_CATEGORY_SQL} ELSE 'market' END)`;
  addCommonFilters(where, options, reportCategory);
  return selectPosts(where);
}

export async function listPaginatedPosts(params: {
  boardType: BoardType;
  category?: string | null;
  companyType?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedPostList> {
  const where = new Where();
  where.and("deleted_at IS NULL");
  where.and(`${EFFECTIVE_BOARD_TYPE_SQL} = ${where.add(params.boardType)}`);
  addCommonFilters(where, { category: params.category, companyType: params.companyType, q: params.q }, EFFECTIVE_CATEGORY_SQL);
  return selectPaginatedPosts(where, params.page, params.pageSize);
}

export async function listPaginatedPostsByBoards(params: {
  boardTypes: BoardType[];
  category?: string | null;
  companyType?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedPostList> {
  const where = boardWhere(params.boardTypes);
  addCommonFilters(where, { category: params.category, companyType: params.companyType, q: params.q }, EFFECTIVE_CATEGORY_SQL);
  return selectPaginatedPosts(where, params.page, params.pageSize);
}

export async function listPaginatedPublicReportPosts(params: {
  category?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedPostList> {
  const where = new Where();
  where.and("deleted_at IS NULL");
  where.and(
    `((board_type = 'PUBLIC_REPORT' AND ${EFFECTIVE_VISIBILITY_SQL} = 'PUBLIC') OR (board_type IN ${TEAM_BOARD_SQL} AND category IS DISTINCT FROM 'notice' AND ${EFFECTIVE_VISIBILITY_SQL} = 'PUBLIC'))`,
  );
  const reportCategory = `(CASE WHEN board_type = 'PUBLIC_REPORT' THEN ${EFFECTIVE_CATEGORY_SQL} ELSE 'market' END)`;
  addCommonFilters(where, { category: params.category, q: params.q }, reportCategory);
  return selectPaginatedPosts(where, params.page, params.pageSize);
}

export async function getPost(id: string): Promise<PostRecord | null> {
  const rows = await query<PostRow>("SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL LIMIT 1", [id]);
  return rows[0] ? rowToPost(rows[0]) : null;
}

export async function getReadablePost(params: { id: string; expectedBoardType: BoardType; actorRole: Role }): Promise<PostRecord | null> {
  const post = await getPost(params.id);
  if (!post || post.boardType !== params.expectedBoardType) return null;
  if (
    post.boardType === "PUBLIC_REPORT" &&
    post.visibility !== "PUBLIC" &&
    !hasRoleAtLeast(params.actorRole, "MEMBER")
  ) return null;
  return canReadBoard(post.boardType, params.actorRole) ? post : null;
}

export async function getPublicReadablePost(id: string): Promise<PostRecord | null> {
  const post = await getPost(id);
  if (!post) return null;
  if (post.boardType === "PUBLIC_REPORT") return post.visibility === "PUBLIC" ? post : null;
  if (post.boardType === "RECRUIT_MATERIAL") return canReadBoard(post.boardType, "VISITOR") ? post : null;
  if (isTeamBoardType(post.boardType) && post.visibility === "PUBLIC") return post;
  return null;
}

export async function getEditablePost(params: { id: string; expectedBoardType: BoardType; actor: Actor }): Promise<PostRecord | null> {
  const post = await getReadablePost({ id: params.id, expectedBoardType: params.expectedBoardType, actorRole: params.actor.role });
  if (!post) return null;
  if (!hasRoleAtLeast(params.actor.role, getBoardPolicy(post.boardType).createRole)) return null;
  return canEditPost({ userId: params.actor.id, userRole: params.actor.role, postAuthorId: post.authorId }) ? post : null;
}

export async function listAttachments(postId: string): Promise<AttachmentRecord[]> {
  const rows = await query<AttachmentRow>(
    "SELECT * FROM attachments WHERE post_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC, id ASC",
    [postId],
  );
  return rows.map(rowToAttachment);
}

export async function createPost(params: {
  actor: Actor;
  boardType: BoardType;
  payload: { title?: unknown; content?: unknown } & Record<string, unknown>;
}): Promise<PostRecord> {
  assertNoForbiddenPostFields(params.payload);
  const policy = getBoardPolicy(params.boardType);
  if (!hasRoleAtLeast(params.actor.role, policy.createRole)) throw new Error("접근 권한이 없습니다.");
  if (typeof params.payload.title !== "string" || typeof params.payload.content !== "string") throw new Error("제목과 내용이 필요합니다.");

  const timestamp = now();
  const post: PostRecord = {
    id: randomUUID(),
    boardType: params.boardType,
    category: typeof params.payload.category === "string" && params.payload.category.trim() ? params.payload.category.trim() : defaultCategoryForBoard(params.boardType),
    visibility: normalizeVisibility(params.boardType, params.payload.visibility),
    companyType: normalizeCompanyType(params.boardType, params.payload.companyType),
    title: params.payload.title.trim(),
    content: params.payload.content.trim(),
    authorId: params.actor.id,
    viewCount: 0,
    downloadCount: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };

  return transaction(async (client) => {
    const rows = await client.query<PostRow>(
      `INSERT INTO posts (
        id, board_type, category, visibility, company_type, title, content, author_id,
        view_count, download_count, created_at, updated_at, deleted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, $9, $9, NULL)
      RETURNING *`,
      [post.id, post.boardType, post.category, post.visibility, post.companyType, post.title, post.content, post.authorId, timestamp],
    );

    await appendAuditLog(client, {
      actorId: params.actor.id,
      action: "POST_CREATED",
      resourceType: "post",
      resourceId: post.id,
      metadata: { boardType: post.boardType },
    });

    return rowToPost(rows.rows[0]);
  });
}

export async function updatePost(params: { actor: Actor; id: string; payload: { title?: unknown; content?: unknown } & Record<string, unknown> }): Promise<PostRecord> {
  assertNoForbiddenPostFields(params.payload);

  return transaction(async (client) => {
    const existing = await client.query<PostRow>("SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.id]);
    if (!existing.rows[0]) throw new Error("post not found");
    const post = rowToPost(existing.rows[0]);
    if (!canEditPost({ userId: params.actor.id, userRole: params.actor.role, postAuthorId: post.authorId })) throw new Error("접근 권한이 없습니다.");
    if (!hasRoleAtLeast(params.actor.role, getBoardPolicy(post.boardType).createRole)) throw new Error("접근 권한이 없습니다.");

    let category = post.category;
    if (typeof params.payload.category === "string") category = params.payload.category.trim() || defaultCategoryForBoard(post.boardType);

    let visibility = post.visibility;
    if (typeof params.payload.visibility === "string") visibility = normalizeVisibility(post.boardType, params.payload.visibility);

    let companyType = post.companyType;
    if (post.boardType === "INTERVIEW_REVIEW" && Object.prototype.hasOwnProperty.call(params.payload, "companyType")) {
      companyType = normalizeCompanyType(post.boardType, params.payload.companyType);
    }

    const title = typeof params.payload.title === "string" ? params.payload.title.trim() : post.title;
    const content = typeof params.payload.content === "string" ? params.payload.content.trim() : post.content;

    const rows = await client.query<PostRow>(
      `UPDATE posts
        SET category = $2, visibility = $3, company_type = $4, title = $5, content = $6, updated_at = $7
        WHERE id = $1
        RETURNING *`,
      [params.id, category, visibility, companyType, title, content, now()],
    );

    await appendAuditLog(client, {
      actorId: params.actor.id,
      action: "POST_UPDATED",
      resourceType: "post",
      resourceId: params.id,
      metadata: {},
    });

    return rowToPost(rows.rows[0]);
  });
}

export async function deletePost(params: { actor: Actor; id: string }): Promise<void> {
  await transaction(async (client) => {
    const existing = await client.query<PostRow>("SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.id]);
    if (!existing.rows[0]) throw new Error("post not found");
    const post = rowToPost(existing.rows[0]);
    if (!canEditPost({ userId: params.actor.id, userRole: params.actor.role, postAuthorId: post.authorId })) throw new Error("접근 권한이 없습니다.");
    if (!hasRoleAtLeast(params.actor.role, getBoardPolicy(post.boardType).createRole)) throw new Error("접근 권한이 없습니다.");

    const timestamp = now();
    await client.query("UPDATE posts SET deleted_at = $2, updated_at = $2 WHERE id = $1", [params.id, timestamp]);
    await appendAuditLog(client, {
      actorId: params.actor.id,
      action: "POST_DELETED",
      resourceType: "post",
      resourceId: params.id,
      metadata: {},
    });
  });
}

function contentLength(contents: string | Uint8Array | undefined): number {
  if (typeof contents === "string") return Buffer.byteLength(contents);
  if (contents) return contents.byteLength;
  return 0;
}

export async function addAttachment(params: { actor: Actor; postId: string; filename: string; mimeType: string; contents?: string | Uint8Array; fileSize?: number }): Promise<AttachmentRecord> {
  const post = await getPost(params.postId);
  if (!post) throw new Error("post not found");
  if (!canEditPost({ userId: params.actor.id, userRole: params.actor.role, postAuthorId: post.authorId })) throw new Error("접근 권한이 없습니다.");
    if (!hasRoleAtLeast(params.actor.role, getBoardPolicy(post.boardType).createRole)) throw new Error("접근 권한이 없습니다.");
  const policy = getBoardPolicy(post.boardType);
  if (!policy.allowAttachments || policy.storage === "none") throw new Error("attachments are not allowed for this board");
  const fallbackContents = "local demo attachment\n";
  const validation = validateUpload({ filename: params.filename, fileSize: params.fileSize ?? (contentLength(params.contents) || Buffer.byteLength(fallbackContents)) });
  if (!validation.ok) throw new Error(validation.reason);
  const storageKey = `${post.boardType.toLowerCase()}/${randomUUID()}-${sanitizeFilename(params.filename)}`;
  await writeObject(policy.storage, storageKey, params.contents ?? fallbackContents);

  const rows = await query<AttachmentRow>(
    `INSERT INTO attachments (
      id, post_id, storage_key, original_filename, mime_type, file_size, checksum,
      uploaded_by, created_at, deleted_at
    ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, NULL)
    RETURNING *`,
    [
      randomUUID(),
      post.id,
      storageKey,
      sanitizeFilename(params.filename),
      params.mimeType,
      params.fileSize ?? (contentLength(params.contents) || Buffer.byteLength(fallbackContents)),
      params.actor.id,
      now(),
    ],
  );
  return rowToAttachment(rows[0]);
}

export async function recordAttachmentBlob(params: {
  actor: Actor;
  postId: string;
  storageKey: string;
  filename: string;
  mimeType: string;
  fileSize: number;
}): Promise<AttachmentRecord> {
  const validation = validateUpload({ filename: params.filename, fileSize: params.fileSize });
  if (!validation.ok) throw new Error(validation.reason);

  return transaction(async (client) => {
    const existingPost = await client.query<PostRow>("SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.postId]);
    if (!existingPost.rows[0]) throw new Error("post not found");
    const post = rowToPost(existingPost.rows[0]);
    if (!canEditPost({ userId: params.actor.id, userRole: params.actor.role, postAuthorId: post.authorId })) throw new Error("access denied");
    if (!hasRoleAtLeast(params.actor.role, getBoardPolicy(post.boardType).createRole)) throw new Error("access denied");
    const policy = getBoardPolicy(post.boardType);
    if (!policy.allowAttachments || policy.storage === "none") throw new Error("attachments are not allowed for this board");

    const prefix = `posts/${post.id}/`;
    if (!params.storageKey.startsWith(prefix)) throw new Error("invalid attachment storage key");

    const cleanFilename = sanitizeFilename(params.filename);
    const existing = await client.query<AttachmentRow>(
      "SELECT * FROM attachments WHERE storage_key = $1 ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE",
      [params.storageKey],
    );

    if (existing.rows[0]) {
      if (existing.rows[0].post_id !== post.id) throw new Error("attachment storage key belongs to another post");
      const rows = await client.query<AttachmentRow>(
        `UPDATE attachments
          SET original_filename = $2, mime_type = $3, file_size = $4, uploaded_by = $5, deleted_at = NULL
          WHERE id = $1
          RETURNING *`,
        [existing.rows[0].id, cleanFilename, params.mimeType, params.fileSize, params.actor.id],
      );
      return rowToAttachment(rows.rows[0]);
    }

    const rows = await client.query<AttachmentRow>(
      `INSERT INTO attachments (
        id, post_id, storage_key, original_filename, mime_type, file_size, checksum,
        uploaded_by, created_at, deleted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, NULL)
      RETURNING *`,
      [randomUUID(), post.id, params.storageKey, cleanFilename, params.mimeType, params.fileSize, params.actor.id, now()],
    );
    return rowToAttachment(rows.rows[0]);
  });
}

export async function getAttachmentForDownload(params: { actorRole: Role; attachmentId: string; actorId?: string | null; viewer?: MemberContentViewer }): Promise<{ attachment: AttachmentRecord; post: PostRecord }> {
  return transaction(async (client) => {
    const attachmentRows = await client.query<AttachmentRow>(
      "SELECT * FROM attachments WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [params.attachmentId],
    );
    if (!attachmentRows.rows[0]) throw new Error("attachment not found");
    const attachment = rowToAttachment(attachmentRows.rows[0]);

    const postRows = await client.query<PostRow>("SELECT * FROM posts WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [attachment.postId]);
    if (!postRows.rows[0]) throw new Error("post not found");
    const post = rowToPost(postRows.rows[0]);

    const policy = getBoardPolicy(post.boardType);
    const requiredRole = post.boardType === "PUBLIC_REPORT" && post.visibility !== "PUBLIC" ? "MEMBER" : policy.readRole;
    const publicAttachment = post.visibility === "PUBLIC" &&
      (post.boardType === "PUBLIC_REPORT" || post.boardType === "RECRUIT_MATERIAL" || isTeamBoardType(post.boardType));
    if (!hasRoleAtLeast(params.actorRole, requiredRole) && !publicAttachment) throw new Error("접근 권한이 없습니다.");
    // Reports 학회원 공개 자료 첨부: 정보공개 동의 회원·관리자·작성자만
    if (params.viewer !== undefined && isReportBoardType(post.boardType) && post.visibility !== "PUBLIC" && !canViewReportPost(params.viewer, post)) throw new Error("접근 권한이 없습니다.");

    const counted = await client.query<PostRow>(
      "UPDATE posts SET download_count = download_count + 1 WHERE id = $1 RETURNING *",
      [post.id],
    );

    if (policy.storage === "private" || post.visibility !== "PUBLIC") {
      await appendAuditLog(client, {
        actorId: params.actorId ?? null,
        action: "ATTACHMENT_DOWNLOADED",
        resourceType: "attachment",
        resourceId: attachment.id,
        metadata: { boardType: post.boardType },
      });
    }

    return { attachment, post: rowToPost(counted.rows[0]) };
  });
}

export async function recordInterviewViewed(params: { actorId: string; postId: string }): Promise<void> {
  await transaction(async (client) => {
    const existing = await client.query<PostRow>(
      "SELECT * FROM posts WHERE id = $1 AND board_type = 'INTERVIEW_REVIEW' AND deleted_at IS NULL FOR UPDATE",
      [params.postId],
    );
    if (!existing.rows[0]) throw new Error("interview review not found");

    await client.query("UPDATE posts SET view_count = view_count + 1 WHERE id = $1", [params.postId]);
    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "INTERVIEW_VIEWED",
      resourceType: "post",
      resourceId: params.postId,
      metadata: {},
    });
  });
}
