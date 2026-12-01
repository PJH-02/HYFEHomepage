"use client";
import { useState } from "react";

export function AccountEmailForm({ initialEmail }: { initialEmail: string }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  return <form className="authCard formStack" onSubmit={async event => {
    event.preventDefault(); if (pending) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/auth/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || "이메일을 저장하지 못했습니다.");
      setMessage("계정 복구용 이메일을 저장했습니다.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setPending(false); }
  }}>
    <div className="formGroup"><label htmlFor="account-email">계정 복구용 이메일</label><input className="field" id="account-email" type="email" name="email" autoComplete="email" maxLength={254} required defaultValue={initialEmail} /><p className="muted">아이디 찾기와 비밀번호 재설정 안내를 받을 주소입니다.</p></div>
    <button className="button" disabled={pending}>{pending ? "저장 중…" : "저장"}</button>
    {message ? <p className="formMessage" role="status">{message}</p> : null}
  </form>;
}
