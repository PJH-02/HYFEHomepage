import type {
  AlumniProfileRecord,
  AttachmentRecord,
  AuditLogRecord,
  BannerRecord,
  HistoryEventRecord,
  PostRecord,
  PostVisibility,
  RecruitmentAssetRecord,
  UserRecord,
} from "@/lib/db/schema";

export type NumericValue = number | string;

export type UserRow = {
  id: string;
  login_id: string;
  password_hash: string;
  name: string;
  role: UserRecord["role"];
  approved_at: string | null;
  approved_by: string | null;
  rejected_at: string | null;
  rejected_by: string | null;
  rejection_reason: string | null;
  last_login_at: string | null;
  failed_login_count: NumericValue;
  locked_until: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type PostRow = {
  id: string;
  board_type: PostRecord["boardType"];
  category: string | null;
  visibility: PostRecord["visibility"];
  company_type: string | null;
  title: string;
  content: string;
  author_id: string;
  view_count: NumericValue;
  download_count: NumericValue;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type AttachmentRow = {
  id: string;
  post_id: string;
  storage_key: string;
  original_filename: string;
  mime_type: string;
  file_size: NumericValue;
  checksum: string | null;
  uploaded_by: string;
  created_at: string;
  deleted_at: string | null;
};

export type BannerRow = {
  id: string;
  page_key: string;
  desktop_image_key: string;
  mobile_image_key: string | null;
  alt_text: string;
  overlay_opacity: NumericValue;
  object_position: string;
  updated_by: string;
  updated_at: string;
};

export type RecruitmentAssetRow = {
  id: string;
  asset_type: RecruitmentAssetRecord["assetType"];
  storage_key: string;
  original_filename: string;
  mime_type: string;
  file_size: NumericValue;
  download_count: NumericValue;
  is_active: boolean;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
};

export type HistoryEventRow = {
  id: string;
  year: NumericValue;
  term_label: string | null;
  month: NumericValue | null;
  content: string;
  is_highlight: boolean;
  sort_order: NumericValue;
  created_at: string;
  updated_at: string;
};

export type AlumniProfileRow = {
  id: string;
  name: string | null;
  cohort: string | null;
  industry: string;
  company: string | null;
  role_title: string | null;
  profile_text: string | null;
  show_name: boolean;
  show_company: boolean;
  show_role_title: boolean;
  consent_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type AuditLogRow = {
  id: string;
  actor_id: string | null;
  action: AuditLogRecord["action"];
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  metadata: unknown;
  created_at: string;
};

export function toNumber(value: NumericValue | null): number | null {
  if (value === null) return null;
  return typeof value === "number" ? value : Number(value);
}

export function toMetadata(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function defaultVisibilityForBoard(boardType: PostRecord["boardType"]): PostVisibility {
  return boardType === "PUBLIC_REPORT" || boardType === "RECRUIT_MATERIAL" ? "PUBLIC" : "PRIVATE";
}

export function rowToUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    loginId: row.login_id,
    passwordHash: row.password_hash,
    name: row.name,
    role: row.role,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by,
    rejectedAt: row.rejected_at,
    rejectedBy: row.rejected_by,
    rejectionReason: row.rejection_reason,
    lastLoginAt: row.last_login_at,
    failedLoginCount: toNumber(row.failed_login_count) ?? 0,
    lockedUntil: row.locked_until,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function rowToPost(row: PostRow): PostRecord {
  const boardType = row.board_type.startsWith("TEAM_") && row.category === "notice" ? "MEMBER_NOTICE" : row.board_type;
  const visibility =
    row.visibility ?? (boardType.startsWith("TEAM_") && row.category === "session-material" ? "PUBLIC" : defaultVisibilityForBoard(boardType));
  return {
    id: row.id,
    boardType,
    category: boardType === "MEMBER_NOTICE" && row.category === "notice" ? "general" : row.category,
    visibility,
    companyType: row.company_type ?? null,
    title: row.title,
    content: row.content,
    authorId: row.author_id,
    viewCount: toNumber(row.view_count) ?? 0,
    downloadCount: toNumber(row.download_count) ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function rowToAttachment(row: AttachmentRow): AttachmentRecord {
  return {
    id: row.id,
    postId: row.post_id,
    storageKey: row.storage_key,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: toNumber(row.file_size) ?? 0,
    checksum: row.checksum,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export function rowToBanner(row: BannerRow): BannerRecord {
  return {
    id: row.id,
    pageKey: row.page_key,
    desktopImageKey: row.desktop_image_key,
    mobileImageKey: row.mobile_image_key,
    altText: row.alt_text,
    overlayOpacity: toNumber(row.overlay_opacity) ?? 0,
    objectPosition: row.object_position,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export function rowToRecruitmentAsset(row: RecruitmentAssetRow): RecruitmentAssetRecord {
  return {
    id: row.id,
    assetType: row.asset_type,
    storageKey: row.storage_key,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: toNumber(row.file_size) ?? 0,
    downloadCount: toNumber(row.download_count) ?? 0,
    isActive: row.is_active,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowToHistoryEvent(row: HistoryEventRow): HistoryEventRecord {
  return {
    id: row.id,
    year: toNumber(row.year) ?? 0,
    termLabel: row.term_label,
    month: toNumber(row.month),
    content: row.content,
    isHighlight: row.is_highlight,
    sortOrder: toNumber(row.sort_order) ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowToAlumniProfile(row: AlumniProfileRow): AlumniProfileRecord {
  return {
    id: row.id,
    name: row.name,
    cohort: row.cohort,
    industry: row.industry,
    company: row.company,
    roleTitle: row.role_title,
    profileText: row.profile_text,
    showName: row.show_name,
    showCompany: row.show_company,
    showRoleTitle: row.show_role_title,
    consentAt: row.consent_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function rowToAuditLog(row: AuditLogRow): AuditLogRecord {
  return {
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    metadata: toMetadata(row.metadata),
    createdAt: row.created_at,
  };
}
