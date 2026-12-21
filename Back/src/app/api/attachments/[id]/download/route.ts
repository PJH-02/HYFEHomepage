import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getBoardPolicy } from "@/lib/board-policy/board-policy";
import { getAttachmentForDownload } from "@/lib/db/post-repository";
import { objectBodyToResponseBody, readObjectBody } from "@/lib/storage/object-storage";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await getSessionUser();
  const actorRole = user?.role ?? "VISITOR";
  try {
    const { attachment, post } = await getAttachmentForDownload({ actorRole, actorId: user?.id ?? null, attachmentId: id, viewer: user });
    const policy = getBoardPolicy(post.boardType);
    if (policy.storage === "none") throw new Error("attachment storage unavailable");
    const body = await readObjectBody(policy.storage, attachment.storageKey);
    const fallback=attachment.originalFilename.replace(/[^A-Za-z0-9._-]/g,"_").slice(0,120)||"download";
    return new Response(objectBodyToResponseBody(body), { headers: { "content-type": attachment.mimeType, "content-disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(attachment.originalFilename)}`, "X-Content-Type-Options":"nosniff", "Cache-Control":"private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 403 });
  }
}
