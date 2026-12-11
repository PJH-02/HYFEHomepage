"use client";

import { useState, type FormEvent } from "react";
import styles from "./AdminMemberManagement.module.css";

export function AdminMemberManagement({ actorId: _actorId }: { actorId: string }) {
  const [createLoginId, setCreateLoginId] = useState("hyfeadmin");
  const [createName, setCreateName] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createPasswordConfirm, setCreatePasswordConfirm] = useState("");
  const [createMessage, setCreateMessage] = useState("");
  const [creating, setCreating] = useState(false);

  const createAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateMessage("");
    if (createPassword.length < 12 || createPassword.length > 128) {
      setCreateMessage("비밀번호는 12~128자로 입력하세요.");
      return;
    }
    if (!/[A-Za-z]/.test(createPassword) || !/\d/.test(createPassword)) {
      setCreateMessage("비밀번호에 영문과 숫자를 모두 포함하세요.");
      return;
    }
    if (createPassword !== createPasswordConfirm) {
      setCreateMessage("비밀번호가 서로 다릅니다.");
      return;
    }
    setCreating(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          loginId: createLoginId.trim(),
          name: createName.trim(),
          password: createPassword,
          passwordConfirm: createPasswordConfirm,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || "관리자 계정을 만들지 못했습니다.");
      setCreatePassword("");
      setCreatePasswordConfirm("");
      setCreateName("");
      setCreateMessage("관리자 계정을 만들었습니다. 새 계정으로 로그인해 본인 프로필을 완성한 뒤 기존 vat1113 계정 권한을 변경하세요.");
    } catch (error) {
      setCreateMessage(error instanceof Error ? error.message : "관리자 계정을 만들지 못했습니다.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <section aria-label="관리자 계정 · 학회원 관리" className={styles.section}>
      <div className={styles.createForm} style={{ marginBottom: "1.25rem" }}>
        <h3>학회원 검색 · 프로필 · 권한 관리</h3>
        <p>가입된 전체 인원의 기수/팀 필터, 사진·직무·기수·팀 수정 및 권한 변경은 학회원 정보 수정 메뉴에서 할 수 있습니다.</p>
        {/* Next Link(화면 안 이동)로는 body의 페이지 표시가 /admin 그대로 남아 가입 승인 화면이 다시 보임 → 일반 링크로 페이지를 새로 엶 (상단 띠의 '학회원 정보 수정'과 같은 방식) */}
        <a className="btn btn--primary btn--s" href="/admin/profiles" style={{ textDecoration: "none", justifySelf: "start" }}>
          학회원 정보 수정 열기
        </a>
      </div>

      <form className={styles.createForm} aria-label="관리자 계정 생성" onSubmit={createAdmin}>
        <h3>관리자 계정 만들기</h3>
        <p>새 계정은 관리자 권한으로 생성됩니다. 본인 프로필을 완성한 뒤 기존 계정 권한을 조정하세요.</p>
        <div>
          <label htmlFor="new-admin-login-id">아이디</label>
          <input
            id="new-admin-login-id"
            required
            minLength={4}
            maxLength={16}
            pattern="[A-Za-z0-9]{4,16}"
            value={createLoginId}
            onChange={(event) => setCreateLoginId(event.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="new-admin-name">이름</label>
          <input
            id="new-admin-name"
            required
            minLength={2}
            maxLength={40}
            value={createName}
            onChange={(event) => setCreateName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="new-admin-password">비밀번호</label>
          <input
            id="new-admin-password"
            required
            type="password"
            minLength={12}
            maxLength={128}
            value={createPassword}
            onChange={(event) => setCreatePassword(event.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div>
          <label htmlFor="new-admin-password-confirm">비밀번호 확인</label>
          <input
            id="new-admin-password-confirm"
            required
            type="password"
            minLength={12}
            maxLength={128}
            value={createPasswordConfirm}
            onChange={(event) => setCreatePasswordConfirm(event.target.value)}
            autoComplete="new-password"
          />
        </div>
        <button type="submit" disabled={creating}>
          {creating ? "계정 만드는 중…" : "관리자 계정 생성"}
        </button>
        {createMessage && <p role="status">{createMessage}</p>}
      </form>
    </section>
  );
}
