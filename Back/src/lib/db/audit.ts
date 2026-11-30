import { randomUUID } from "node:crypto";
import type { Queryable } from "@/lib/db/queryable";
import type { AuditAction } from "@/lib/db/schema";

export type AuditLogInput = {
  actorId: string | null;
  action: AuditAction;
  resourceType: string;
  resourceId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function appendAuditLog(client: Queryable, input: AuditLogInput): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (
      id, actor_id, action, resource_type, resource_id, ip_address, user_agent, metadata, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
    [
      randomUUID(),
      input.actorId,
      input.action,
      input.resourceType,
      input.resourceId,
      input.ipAddress ?? null,
      input.userAgent ?? "local-demo",
      JSON.stringify(input.metadata ?? {}),
      new Date().toISOString(),
    ],
  );
}
