import { hasRoleAtLeast, type Role, type StoredRole } from "@/lib/authorization/roles";

/**
 * 학회원 전용 정보(다른 학회원 Member 명단, Reports의 학회원 공개 자료) 열람 규칙 (QA 2026-12-21).
 * - 관리자: 항상 열람
 * - 승인 회원(MEMBER·INTERVIEW_REVIEWER): 본인 프로필에 정보공개 동의를 한 경우에만 열람
 * - 그 외(비로그인·승인 대기): 열람 불가
 */
export type MemberContentViewer = { id: string; role: StoredRole; publicConsent?: boolean } | null | undefined;

export const REPORT_BOARD_TYPES = ["PUBLIC_REPORT", "TEAM_IB_OUTPUT", "TEAM_RESEARCH_OUTPUT", "TEAM_DERIVATIVES_OUTPUT", "TEAM_QUANT_OUTPUT"] as const;

export function isReportBoardType(boardType: string): boolean {
  return (REPORT_BOARD_TYPES as readonly string[]).includes(boardType);
}

export function canViewMemberOnlyContent(viewer: MemberContentViewer): boolean {
  if (!viewer) return false;
  if (viewer.role === "ADMIN") return true;
  return hasRoleAtLeast(viewer.role, "MEMBER") && viewer.publicConsent === true;
}

/** 승인 회원이지만 정보공개 동의를 하지 않아 학회원 전용 정보가 막힌 상태인지 */
export function isConsentLocked(viewer: MemberContentViewer): boolean {
  return Boolean(viewer && hasRoleAtLeast(viewer.role, "MEMBER") && !canViewMemberOnlyContent(viewer));
}

/** Reports 자료(공개 리포트·팀 자료) 한 건을 볼 수 있는지. 전체 공개는 누구나, 학회원 공개는 동의한 회원·관리자·작성자 본인 */
export function canViewReportPost(viewer: MemberContentViewer, post: { visibility: string; authorId: string }): boolean {
  if (post.visibility === "PUBLIC") return true;
  if (!viewer) return false;
  if (canViewMemberOnlyContent(viewer)) return true;
  return hasRoleAtLeast(viewer.role, "MEMBER") && viewer.id === post.authorId;
}

/** 게시판 권한(canReadBoard 등)에 넘길 역할. 동의하지 않은 회원은 학회원 공개 자료에 대해 승인 대기 회원처럼 취급 */
export function memberContentRole(viewer: MemberContentViewer): Role {
  if (!viewer) return "VISITOR";
  return isConsentLocked(viewer) ? "PENDING_USER" : viewer.role;
}
