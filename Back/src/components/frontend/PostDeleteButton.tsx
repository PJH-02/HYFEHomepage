"use client";

import { useState } from "react";

/**
 * 게시글 상세의 '삭제' 버튼 (작성자 · 관리자에게만 렌더링).
 * 권한은 서버(DELETE /api/posts/[id] → canEditPost: 관리자 또는 작성자)가 다시 확인한다.
 */
export function PostDeleteButton({ id, redirectHref, endpoint, label = "게시글" }: { id: string; redirectHref: string; endpoint?: string; label?: string }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <>
      <button
        type="button"
        className="btn btn--secondary"
        style={{ color: "#b42318" }}
        disabled={pending}
        onClick={async () => {
          if (!window.confirm(`이 ${label}을(를) 삭제할까요? 삭제하면 목록에서 사라집니다.`)) return;
          setPending(true);
          setMessage("");
          try {
            const response = await fetch(endpoint ?? `/api/posts/${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin" });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || data.ok === false) throw new Error(typeof data.message === "string" && data.message ? data.message : "삭제하지 못했습니다.");
            window.location.assign(redirectHref);
          } catch (error) {
            setMessage((error as Error).message);
            setPending(false);
          }
        }}
      >
        {pending ? "삭제 중…" : "삭제"}
      </button>
      {message ? <span className="formMessage" role="status">{message}</span> : null}
    </>
  );
}
