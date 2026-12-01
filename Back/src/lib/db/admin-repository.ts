import { randomUUID } from "node:crypto";
import { appendAuditLog } from "@/lib/db/audit";
import { transaction } from "@/lib/db/postgres";
import { rowToBanner, rowToRecruitmentAsset, type BannerRow, type RecruitmentAssetRow } from "@/lib/db/rows";
import type { BannerRecord, RecruitmentAssetRecord, RecruitmentAssetType } from "@/lib/db/schema";
import { writeObject } from "@/lib/storage/object-storage";
import { sanitizeFilename, validateUpload } from "@/lib/storage/upload-validation";

const now = () => new Date().toISOString();

export async function updateBanner(params: {
  actorId: string;
  bannerId: string;
  altText?: string;
  overlayOpacity?: number;
}): Promise<BannerRecord> {
  return transaction(async (client) => {
    const existing = await client.query<BannerRow>("SELECT * FROM banners WHERE id = $1 FOR UPDATE", [params.bannerId]);
    if (!existing.rows[0]) throw new Error("banner not found");
    const banner = rowToBanner(existing.rows[0]);

    let altText = banner.altText;
    let overlayOpacity = banner.overlayOpacity;
    if (typeof params.altText === "string" && params.altText.trim()) altText = params.altText.trim();
    if (typeof params.overlayOpacity === "number" && Number.isFinite(params.overlayOpacity)) {
      overlayOpacity = Math.min(0.9, Math.max(0, params.overlayOpacity));
    }

    const updated = await client.query<BannerRow>(
      `UPDATE banners
        SET alt_text = $2, overlay_opacity = $3, updated_by = $4, updated_at = $5
        WHERE id = $1
        RETURNING *`,
      [params.bannerId, altText, overlayOpacity, params.actorId, now()],
    );

    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "BANNER_UPDATED",
      resourceType: "banner",
      resourceId: params.bannerId,
      metadata: { pageKey: banner.pageKey },
    });

    return rowToBanner(updated.rows[0]);
  });
}

export async function updateRecruitmentAsset(params: {
  actorId: string;
  assetId: string;
  isActive: boolean;
}): Promise<RecruitmentAssetRecord> {
  return transaction(async (client) => {
    const existing = await client.query<RecruitmentAssetRow>("SELECT * FROM recruitment_assets WHERE id = $1 FOR UPDATE", [params.assetId]);
    if (!existing.rows[0]) throw new Error("recruitment asset not found");
    const asset = rowToRecruitmentAsset(existing.rows[0]);

    if (params.isActive) {
      await client.query("UPDATE recruitment_assets SET is_active = FALSE WHERE asset_type = $1 AND id <> $2", [asset.assetType, asset.id]);
    }

    const updated = await client.query<RecruitmentAssetRow>(
      `UPDATE recruitment_assets
        SET is_active = $2, updated_at = $3
        WHERE id = $1
        RETURNING *`,
      [asset.id, params.isActive, now()],
    );

    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "RECRUITMENT_ASSET_UPDATED",
      resourceType: "recruitment_asset",
      resourceId: asset.id,
      metadata: { assetType: asset.assetType, isActive: params.isActive },
    });

    return rowToRecruitmentAsset(updated.rows[0]);
  });
}

function contentLength(contents: string | Uint8Array): number {
  return typeof contents === "string" ? Buffer.byteLength(contents) : contents.byteLength;
}

export async function recordRecruitmentAssetBlob(params: {
  actorId: string;
  assetType: RecruitmentAssetType;
  storageKey: string;
  filename: string;
  mimeType: string;
  fileSize: number;
}): Promise<RecruitmentAssetRecord> {
  const validation = validateUpload({ filename: params.filename, fileSize: params.fileSize });
  if (!validation.ok) throw new Error(validation.reason);

  const prefix = `recruiting/${params.assetType.toLowerCase()}/`;
  if (!params.storageKey.startsWith(prefix)) throw new Error("invalid recruitment asset storage key");

  const cleanFilename = sanitizeFilename(params.filename);

  return transaction(async (client) => {
    await client.query("UPDATE recruitment_assets SET is_active = FALSE WHERE asset_type = $1", [params.assetType]);

    const existing = await client.query<RecruitmentAssetRow>(
      "SELECT * FROM recruitment_assets WHERE storage_key = $1 ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE",
      [params.storageKey],
    );

    const timestamp = now();
    let updated: RecruitmentAssetRow;
    if (existing.rows[0]) {
      const rows = await client.query<RecruitmentAssetRow>(
        `UPDATE recruitment_assets
          SET asset_type = $2, original_filename = $3, mime_type = $4, file_size = $5,
              is_active = TRUE, uploaded_by = $6, updated_at = $7
          WHERE id = $1
          RETURNING *`,
        [existing.rows[0].id, params.assetType, cleanFilename, params.mimeType, params.fileSize, params.actorId, timestamp],
      );
      updated = rows.rows[0];
    } else {
      const rows = await client.query<RecruitmentAssetRow>(
        `INSERT INTO recruitment_assets (
          id, asset_type, storage_key, original_filename, mime_type, file_size,
          download_count, is_active, uploaded_by, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 0, TRUE, $7, $8, $8)
        RETURNING *`,
        [randomUUID(), params.assetType, params.storageKey, cleanFilename, params.mimeType, params.fileSize, params.actorId, timestamp],
      );
      updated = rows.rows[0];
    }

    const asset = rowToRecruitmentAsset(updated);
    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "RECRUITMENT_ASSET_UPDATED",
      resourceType: "recruitment_asset",
      resourceId: asset.id,
      metadata: { assetType: asset.assetType, filename: asset.originalFilename },
    });

    return asset;
  });
}

export async function replaceRecruitmentAsset(params: {
  actorId: string;
  assetType: RecruitmentAssetType;
  filename: string;
  mimeType: string;
  contents: string | Uint8Array;
  fileSize?: number;
}): Promise<RecruitmentAssetRecord> {
  const size = params.fileSize ?? contentLength(params.contents);
  const validation = validateUpload({ filename: params.filename, fileSize: size });
  if (!validation.ok) throw new Error(validation.reason);

  const cleanFilename = sanitizeFilename(params.filename);
  const storageKey = `recruiting/${params.assetType.toLowerCase()}/${randomUUID()}-${cleanFilename}`;
  await writeObject("public", storageKey, params.contents);
  return recordRecruitmentAssetBlob({
    actorId: params.actorId,
    assetType: params.assetType,
    storageKey,
    filename: cleanFilename,
    mimeType: params.mimeType,
    fileSize: size,
  });
}
