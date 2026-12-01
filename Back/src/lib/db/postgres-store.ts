import { isRemoteDatabase, query, transaction } from "@/lib/db/postgres";
import type {
  AlumniProfileRow,
  AttachmentRow,
  AuditLogRow,
  BannerRow,
  HistoryEventRow,
  PostRow,
  RecruitmentAssetRow,
  UserRow,
} from "@/lib/db/rows";
import {
  rowToAlumniProfile,
  rowToAttachment,
  rowToAuditLog,
  rowToBanner,
  rowToHistoryEvent,
  rowToPost,
  rowToRecruitmentAsset,
  rowToUser,
} from "@/lib/db/rows";
import type { DemoDatabase } from "@/lib/db/schema";

export async function loadSqlDatabase(): Promise<DemoDatabase> {
  const [users, posts, attachments, banners, recruitmentAssets, historyEvents, alumniProfiles, auditLogs] = await Promise.all([
    query<UserRow>("SELECT * FROM users ORDER BY created_at ASC, id ASC"),
    query<PostRow>("SELECT * FROM posts ORDER BY created_at ASC, id ASC"),
    query<AttachmentRow>("SELECT * FROM attachments ORDER BY created_at ASC, id ASC"),
    query<BannerRow>("SELECT * FROM banners ORDER BY page_key ASC, id ASC"),
    query<RecruitmentAssetRow>("SELECT * FROM recruitment_assets ORDER BY created_at ASC, id ASC"),
    query<HistoryEventRow>("SELECT * FROM history_events ORDER BY sort_order ASC, year DESC, month DESC NULLS LAST, id ASC"),
    query<AlumniProfileRow>("SELECT * FROM alumni_profiles ORDER BY created_at ASC, id ASC"),
    query<AuditLogRow>("SELECT * FROM audit_logs ORDER BY created_at ASC, id ASC"),
  ]);

  return {
    users: users.map(rowToUser),
    posts: posts.map(rowToPost),
    attachments: attachments.map(rowToAttachment),
    banners: banners.map(rowToBanner),
    recruitmentAssets: recruitmentAssets.map(rowToRecruitmentAsset),
    historyEvents: historyEvents.map(rowToHistoryEvent),
    alumniProfiles: alumniProfiles.map(rowToAlumniProfile),
    auditLogs: auditLogs.map(rowToAuditLog),
  };
}

export const loadPostgresDatabase = loadSqlDatabase;

export async function resetLocalFixtureDatabase(database: DemoDatabase): Promise<void> {
  if (isRemoteDatabase()) {
    throw new Error("Refusing to reset fixtures on a remote database; local adapter is required");
  }

  await transaction(async (client) => {
    await client.query("DELETE FROM password_reset_tokens");
    await client.query("DELETE FROM member_profiles");
    await client.query("DELETE FROM schedule_events");
    await client.query("DELETE FROM request_rate_limits");
    await client.query("DELETE FROM audit_logs");
    await client.query("DELETE FROM attachments");
    await client.query("DELETE FROM recruitment_assets");
    await client.query("DELETE FROM banners");
    await client.query("DELETE FROM history_events");
    await client.query("DELETE FROM alumni_profiles");
    await client.query("DELETE FROM posts");
    await client.query("DELETE FROM users");

    for (const user of database.users) {
      await client.query(
        `INSERT INTO users (
          id, login_id, password_hash, name, role, approved_at, approved_by, rejected_at,
          rejected_by, rejection_reason, last_login_at, failed_login_count, locked_until,
          created_at, updated_at, deleted_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [
          user.id,
          user.loginId,
          user.passwordHash,
          user.name,
          user.role,
          user.approvedAt,
          user.approvedBy,
          user.rejectedAt,
          user.rejectedBy,
          user.rejectionReason,
          user.lastLoginAt,
          user.failedLoginCount,
          user.lockedUntil,
          user.createdAt,
          user.updatedAt,
          user.deletedAt,
        ],
      );
    }

    for (const post of database.posts) {
      await client.query(
        `INSERT INTO posts (
          id, board_type, category, visibility, company_type, title, content, author_id,
          view_count, download_count, created_at, updated_at, deleted_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          post.id,
          post.boardType,
          post.category,
          post.visibility,
          post.companyType,
          post.title,
          post.content,
          post.authorId,
          post.viewCount,
          post.downloadCount,
          post.createdAt,
          post.updatedAt,
          post.deletedAt,
        ],
      );
    }

    for (const attachment of database.attachments) {
      await client.query(
        `INSERT INTO attachments (
          id, post_id, storage_key, original_filename, mime_type, file_size, checksum,
          uploaded_by, created_at, deleted_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          attachment.id,
          attachment.postId,
          attachment.storageKey,
          attachment.originalFilename,
          attachment.mimeType,
          attachment.fileSize,
          attachment.checksum,
          attachment.uploadedBy,
          attachment.createdAt,
          attachment.deletedAt,
        ],
      );
    }

    for (const banner of database.banners) {
      await client.query(
        `INSERT INTO banners (
          id, page_key, desktop_image_key, mobile_image_key, alt_text, overlay_opacity,
          object_position, updated_by, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          banner.id,
          banner.pageKey,
          banner.desktopImageKey,
          banner.mobileImageKey,
          banner.altText,
          banner.overlayOpacity,
          banner.objectPosition,
          banner.updatedBy,
          banner.updatedAt,
        ],
      );
    }

    for (const asset of database.recruitmentAssets) {
      await client.query(
        `INSERT INTO recruitment_assets (
          id, asset_type, storage_key, original_filename, mime_type, file_size,
          download_count, is_active, uploaded_by, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          asset.id,
          asset.assetType,
          asset.storageKey,
          asset.originalFilename,
          asset.mimeType,
          asset.fileSize,
          asset.downloadCount,
          asset.isActive,
          asset.uploadedBy,
          asset.createdAt,
          asset.updatedAt,
        ],
      );
    }

    for (const event of database.historyEvents) {
      await client.query(
        `INSERT INTO history_events (
          id, year, term_label, month, content, is_highlight, sort_order, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [event.id, event.year, event.termLabel, event.month, event.content, event.isHighlight, event.sortOrder, event.createdAt, event.updatedAt],
      );
    }

    for (const profile of database.alumniProfiles) {
      await client.query(
        `INSERT INTO alumni_profiles (
          id, name, cohort, industry, company, role_title, profile_text, show_name,
          show_company, show_role_title, consent_at, created_at, updated_at, deleted_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          profile.id,
          profile.name,
          profile.cohort,
          profile.industry,
          profile.company,
          profile.roleTitle,
          profile.profileText,
          profile.showName,
          profile.showCompany,
          profile.showRoleTitle,
          profile.consentAt,
          profile.createdAt,
          profile.updatedAt,
          profile.deletedAt,
        ],
      );
    }

    for (const log of database.auditLogs) {
      await client.query(
        `INSERT INTO audit_logs (
          id, actor_id, action, resource_type, resource_id, ip_address, user_agent, metadata, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
        [
          log.id,
          log.actorId,
          log.action,
          log.resourceType,
          log.resourceId,
          log.ipAddress,
          log.userAgent,
          JSON.stringify(log.metadata ?? {}),
          log.createdAt,
        ],
      );
    }
  });
}
