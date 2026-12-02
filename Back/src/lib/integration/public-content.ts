import { createHash } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { isRemoteDatabase, query } from "@/lib/db/postgres";

export const PUBLIC_CONTENT_CACHE_VERSION = "v1";
export const PUBLIC_RECRUITING_TAG = "public-recruiting";
export const PUBLIC_HISTORY_TAG = "public-history";
export const PUBLIC_BANNERS_TAG = "public-banners";
export const PUBLIC_CONTENT_TAGS = [PUBLIC_RECRUITING_TAG, PUBLIC_HISTORY_TAG, PUBLIC_BANNERS_TAG] as const;
export const PUBLIC_CONTENT_REVALIDATE_SECONDS = 60;

export type PublicBannerOverride = { pageKey: string; altText: string; overlayOpacity: number };

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

/** Namespace persistent cache keys by adapter and database target, never by raw connection text. */
function cacheNamespace(): string {
  if (isRemoteDatabase()) {
    return `neon-${digest(process.env.DATABASE_URL?.trim() ?? "")}`;
  }
  return `local-${digest(process.env.HYFE_PGLITE_PATH?.trim() || "./data/pglite")}`;
}

function scopedKey(key: string): string {
  return `${key}:${PUBLIC_CONTENT_CACHE_VERSION}:${cacheNamespace()}`;
}

function scopedTag(tag: string): string {
  return `${tag}:${PUBLIC_CONTENT_CACHE_VERSION}:${cacheNamespace()}`;
}

function isCacheUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return message.includes("incrementalCache missing")
    || message.includes("static generation store missing")
    || message.includes("outside a request scope");
}

async function cached<T>(key: string, tag: string, loader: () => Promise<T>): Promise<T> {
  const run = unstable_cache(loader, [scopedKey(key)], {
    tags: [scopedTag(tag)],
    revalidate: PUBLIC_CONTENT_REVALIDATE_SECONDS,
  });
  try {
    return await run();
  } catch (error) {
    // Unit/integration tests and CLI scripts run without Next's data cache.
    // Never hide a cache failure in production; only bypass a missing cache store.
    if (process.env.NODE_ENV !== "production" && isCacheUnavailable(error)) return loader();
    throw error;
  }
}

/** Actor-independent recruiting settings shared by every authored page. */
export async function getPublicRecruitingSettings(): Promise<Record<string, unknown> | null> {
  return cached("site-settings:recruiting", PUBLIC_RECRUITING_TAG, async () => {
    const rows = await query<{ value: Record<string, unknown> }>("SELECT value FROM site_settings WHERE key='recruiting'");
    return rows[0]?.value ?? null;
  });
}

/**
 * Public history timeline. There is intentionally no admin history mutation API;
 * the 60s TTL covers external edits. Any future writer must call
 * revalidatePublicContent([PUBLIC_HISTORY_TAG]) after a successful write.
 */
export async function getPublicHistory(): Promise<Record<string, unknown>[]> {
  return cached("history-events", PUBLIC_HISTORY_TAG, () =>
    query<Record<string, unknown>>("SELECT id,year,term_label AS \"termLabel\",month,content,is_highlight AS \"isHighlight\",sort_order AS \"sortOrder\" FROM history_events ORDER BY sort_order,year DESC LIMIT 300"),
  );
}

/** Public banner overrides retain the original audit-based selection rule. */
export async function getPublicBannerOverrides(): Promise<PublicBannerOverride[]> {
  return cached("banner-overrides", PUBLIC_BANNERS_TAG, () =>
    query<PublicBannerOverride>(
      `SELECT b.page_key AS "pageKey",b.alt_text AS "altText",b.overlay_opacity AS "overlayOpacity"
       FROM banners b WHERE EXISTS (SELECT 1 FROM audit_logs a WHERE a.action='BANNER_UPDATED' AND a.resource_id=b.id)`,
    ),
  );
}

/** Call only after a successful write. Uses Next 16 immediate tag expiry. */
export function revalidatePublicContent(tags: readonly string[] = PUBLIC_CONTENT_TAGS): void {
  for (const tag of tags) revalidateTag(scopedTag(tag), { expire: 0 });
}
