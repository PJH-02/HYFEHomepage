import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { StoredRole } from "@/lib/authorization/roles";
import { appendAuditLog } from "@/lib/db/audit";
import { query, transaction } from "@/lib/db/postgres";
import { rowToUser, type UserRow } from "@/lib/db/rows";
import type { AuditAction, UserRecord } from "@/lib/db/schema";

const now = () => new Date().toISOString();

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505";
}

export async function listUsers(): Promise<UserRecord[]> {
  const rows = await query<UserRow>("SELECT * FROM users ORDER BY created_at ASC, id ASC");
  return rows.map(rowToUser);
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  const rows = await query<UserRow>("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1", [id]);
  return rows[0] ? rowToUser(rows[0]) : null;
}

export async function getUserByLoginId(loginId: string): Promise<UserRecord | null> {
  // 대소문자 구분 없이 찾기: 휴대폰 키보드가 아이디 첫 글자를 대문자로 바꿔 로그인이 안 되던 문제 (lower(login_id)는 이미 유일 인덱스)
  const rows = await query<UserRow>("SELECT * FROM users WHERE lower(login_id) = lower($1) AND deleted_at IS NULL ORDER BY (login_id = $1) DESC LIMIT 1", [loginId.trim()]);
  return rows[0] ? rowToUser(rows[0]) : null;
}

export async function createPendingUser(input: { name: string; loginId: string; password: string }): Promise<UserRecord> {
  const timestamp = now();
  try {
    return await transaction(async (client) => {
      const existing = await client.query<{ id: string }>("SELECT id FROM users WHERE login_id = $1 AND deleted_at IS NULL LIMIT 1", [input.loginId]);
      if (existing.rows.length > 0) throw new Error("loginId already exists");

      const rows = await client.query<UserRow>(
        `INSERT INTO users (
          id, login_id, password_hash, name, role, approved_at, approved_by, rejected_at,
          rejected_by, rejection_reason, last_login_at, failed_login_count, locked_until,
          created_at, updated_at, deleted_at
        ) VALUES ($1, $2, $3, $4, 'PENDING_USER', NULL, NULL, NULL, NULL, NULL, NULL, 0, NULL, $5, $5, NULL)
        RETURNING *`,
        [randomUUID(), input.loginId, hashPassword(input.password), input.name.trim(), timestamp],
      );
      return rowToUser(rows.rows[0]);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new Error("loginId already exists");
    throw error;
  }
}

export async function createAdminAccount(input: { actorId: string; loginId: string; name: string; password: string }): Promise<UserRecord> {
  const timestamp = now();
  try {
    return await transaction(async (client) => {
      await client.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
      const actor = await client.query<{ role: string }>("SELECT role FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [input.actorId]);
      if (actor.rows[0]?.role !== "ADMIN") throw new Error("forbidden: actor is no longer an admin");
      const collision = await client.query<{ id: string }>("SELECT id FROM users WHERE lower(login_id)=lower($1) LIMIT 1", [input.loginId]);
      if (collision.rows.length) throw new Error("loginId already exists");
      const rows = await client.query<UserRow>(
        `INSERT INTO users (id,login_id,password_hash,name,role,approved_at,approved_by,rejected_at,rejected_by,rejection_reason,last_login_at,failed_login_count,locked_until,created_at,updated_at,deleted_at)
         VALUES ($1,$2,$3,$4,'ADMIN',$5,$6,NULL,NULL,NULL,NULL,0,NULL,$5,$5,NULL) RETURNING *`,
        [randomUUID(), input.loginId, hashPassword(input.password), input.name.trim(), timestamp, input.actorId],
      );
      const created = rowToUser(rows.rows[0]);
      await appendAuditLog(client, { actorId: input.actorId, action: "USER_APPROVED", resourceType: "user", resourceId: created.id, metadata: { operation: "ADMIN_ACCOUNT_CREATED", role: "ADMIN" } });
      return created;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new Error("loginId already exists");
    throw error;
  }
}

export async function verifyLogin(loginId: string, password: string): Promise<UserRecord | null> {
  const user = await getUserByLoginId(loginId);
  if (!user) return null;
  return verifyPassword(password, user.passwordHash) ? user : null;
}

export async function changeUserRole(params: { actorId: string; userId: string; role: StoredRole }): Promise<UserRecord> {
  return transaction(async (client) => {
    await client.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
    const actorRows = await client.query<{ role: string }>("SELECT role FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [params.actorId]);
    if (actorRows.rows[0]?.role !== "ADMIN") throw new Error("forbidden: actor is no longer an admin");
    const existing = await client.query<UserRow>("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.userId]);
    if (!existing.rows[0]) throw new Error("user not found");
    const user = rowToUser(existing.rows[0]);
    if (params.actorId === params.userId && params.role !== "ADMIN") throw new Error("cannot demote yourself");
    if (user.role === "ADMIN" && params.role !== "ADMIN") {
      const admins = await client.query<{ count: number }>("SELECT count(*)::int AS count FROM users WHERE role='ADMIN' AND deleted_at IS NULL");
      if (Number(admins.rows[0]?.count ?? 0) <= 1) throw new Error("cannot remove the last admin");
    }

    const timestamp = now();
    let approvedAt = user.approvedAt;
    let approvedBy = user.approvedBy;
    if (params.role !== "PENDING_USER" && !user.approvedAt) {
      approvedAt = timestamp;
      approvedBy = params.actorId;
    }
    if (params.role === "PENDING_USER") { approvedAt = null; approvedBy = null; }

    const updated = await client.query<UserRow>(
      `UPDATE users
        SET role = $2, approved_at = $3, approved_by = $4,
            rejected_at = CASE WHEN $2 = 'PENDING_USER' THEN rejected_at ELSE NULL END,
            rejected_by = CASE WHEN $2 = 'PENDING_USER' THEN rejected_by ELSE NULL END,
            rejection_reason = CASE WHEN $2 = 'PENDING_USER' THEN rejection_reason ELSE NULL END,
            updated_at = $5
        WHERE id = $1
        RETURNING *`,
      [params.userId, params.role, approvedAt, approvedBy, timestamp],
    );

    const action: AuditAction = "ROLE_CHANGED";
    await appendAuditLog(client, {
      actorId: params.actorId,
      action,
      resourceType: "user",
      resourceId: params.userId,
      metadata: { role: params.role },
    });

    return rowToUser(updated.rows[0]);
  });
}

export async function approveUser(params: { actorId: string; userId: string }): Promise<UserRecord> {
  return transaction(async (client) => {
    const existing = await client.query<UserRow>("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.userId]);
    if (!existing.rows[0]) throw new Error("user not found");
    if (existing.rows[0].role === "ADMIN") throw new Error("existing admin cannot be approved as a member");

    const timestamp = now();
    const updated = await client.query<UserRow>(
      `UPDATE users
        SET role = 'MEMBER', approved_at = $2, approved_by = $3,
            rejected_at = NULL, rejected_by = NULL, rejection_reason = NULL, updated_at = $2
        WHERE id = $1
        RETURNING *`,
      [params.userId, timestamp, params.actorId],
    );

    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "USER_APPROVED",
      resourceType: "user",
      resourceId: params.userId,
      metadata: { role: "MEMBER" },
    });

    return rowToUser(updated.rows[0]);
  });
}

export async function rejectUser(params: { actorId: string; userId: string; reason?: string | null }): Promise<UserRecord> {
  return transaction(async (client) => {
    const existing = await client.query<UserRow>("SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.userId]);
    if (!existing.rows[0]) throw new Error("user not found");
    if (existing.rows[0].role === "ADMIN") throw new Error("admin cannot be rejected");

    const timestamp = now();
    const reason = params.reason?.trim() || "관리자 반려";
    const updated = await client.query<UserRow>(
      `UPDATE users
        SET role = 'PENDING_USER', rejected_at = $2, rejected_by = $3, rejection_reason = $4,
            approved_at = NULL, approved_by = NULL, updated_at = $2
        WHERE id = $1
        RETURNING *`,
      [params.userId, timestamp, params.actorId, reason],
    );

    await appendAuditLog(client, {
      actorId: params.actorId,
      action: "USER_REJECTED",
      resourceType: "user",
      resourceId: params.userId,
      metadata: { reason },
    });

    return rowToUser(updated.rows[0]);
  });
}
