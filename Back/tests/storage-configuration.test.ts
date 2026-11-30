import { afterEach, describe, expect, it, vi } from "vitest";
import { shouldUseBlobStorage } from "@/lib/storage/object-storage";

afterEach(() => vi.unstubAllEnvs());

function productionWithoutStorage() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("HYFE_STORAGE_ADAPTER", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  vi.stubEnv("BLOB_STORE_ID", "");
  vi.stubEnv("VERCEL_OIDC_TOKEN", "");
}

describe("production file storage configuration", () => {
  it("fails closed instead of silently losing uploads on ephemeral disk", () => {
    productionWithoutStorage();
    expect(() => shouldUseBlobStorage()).toThrow("Blob credentials are required");
  });
  it("permits the explicit local adapter used by isolated acceptance builds", () => {
    productionWithoutStorage();
    vi.stubEnv("HYFE_STORAGE_ADAPTER", "local");
    expect(shouldUseBlobStorage()).toBe(false);
  });
  it("supports OIDC only when both the identity token and store ID exist", () => {
    productionWithoutStorage();
    vi.stubEnv("VERCEL_OIDC_TOKEN", "local-test-token");
    expect(() => shouldUseBlobStorage()).toThrow();
    vi.stubEnv("BLOB_STORE_ID", "local-test-store");
    expect(shouldUseBlobStorage()).toBe(true);
  });
});
