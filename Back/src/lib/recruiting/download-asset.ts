import { query } from "@/lib/db/postgres";
import { rowToRecruitmentAsset, type RecruitmentAssetRow } from "@/lib/db/rows";
import type { RecruitmentAssetType } from "@/lib/db/schema";
import { objectBodyToResponseBody, readObjectBody, type ObjectBody } from "@/lib/storage/object-storage";

export async function downloadRecruitmentAsset(assetType: RecruitmentAssetType): Promise<Response> {
  const rows = await query<RecruitmentAssetRow>(
    "SELECT * FROM recruitment_assets WHERE asset_type = $1 AND is_active = TRUE ORDER BY created_at ASC, id ASC LIMIT 1",
    [assetType],
  );
  if (!rows[0]) return new Response("active recruitment asset not found", { status: 404 });
  const asset = rowToRecruitmentAsset(rows[0]);

  let body: ObjectBody;
  try {
    body = await readObjectBody("public", asset.storageKey);
  } catch {
    return new Response("recruitment asset file not found", { status: 404 });
  }

  const updated = await query<RecruitmentAssetRow>(
    "UPDATE recruitment_assets SET download_count = download_count + 1, updated_at = $2 WHERE id = $1 RETURNING *",
    [asset.id, new Date().toISOString()],
  );
  const counted = updated[0] ? rowToRecruitmentAsset(updated[0]) : asset;

  const encodedFilename = encodeURIComponent(counted.originalFilename);
  return new Response(objectBodyToResponseBody(body), {
    headers: {
      "content-type": counted.mimeType,
      "content-disposition": `attachment; filename="download"; filename*=UTF-8''${encodedFilename}`,
    },
  });
}
