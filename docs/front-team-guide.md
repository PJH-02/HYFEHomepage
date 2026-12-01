# Front 팀원 작업 안내 (디자인 원본 수정 가이드)

## 1. 핵심 원칙
- **디자인의 유일한 원본은 `Front/design/` 입니다.**
  - `Front/design/mockup/home.html`
  - `Front/design/design-system/tokens.css`, `components.css`
  - `Front/design/mockup/img/` (배경·임원진·결과물·로고 이미지)
- 팀원은 `Next.js`를 배우거나 `Back/` 폴더의 파일을 직접 수정할 필요가 없습니다.
- **절대 `Back/public/design/`, `Back/public/legacy/`, `Back/src/lib/frontend/generated/` 파일을 직접 복사하거나 편집하지 마세요.** 해당 파일들은 빌드 시 `Front/design/`에서 자동 생성되며 Git에 커밋하지 않습니다.

## 2. Back 수정 없이 자동 반영되는 변경
팀원이 팀 원본 저장소(`Sunnyhan5651/HYFE_Homepage`)의 `Front/design/`을 수정하면, 배포용 fork(`PJH-02/HYFEHomepage`) 동기화 및 빌드를 거쳐 다음 항목이 자동으로 반영됩니다.
- 문구·제목·설명·버튼 라벨·링크 텍스트 변경
- CSS 스타일, 색상, 폰트, 간격, 반응형 레이아웃, 화면 배치 변경
- `Front/design/mockup/img/` 내부 이미지 교체 및 새 이미지 추가 (HTML에서 `src="img/..."` 또는 CSS `url("img/...")` 유지)
- 정적 안내 섹션, 타임라인·히스토리·커리큘럼·알럼나이 문구 및 시각 요소 수정

## 3. 반드시 유지해야 하는 최소 DOM 계약 (삭제·이름 변경 금지)
백엔드 기능(로그인, 회원가입, 권한, 리포트, 라운지 게시판, 일정표, 관리자 승인)이 연결되는 아래 `id`·속성·클래스는 유지해야 합니다. 누락되면 빌드가 오류 메시지와 함께 즉시 중단됩니다.

| 기능 영역 | 필수 `id` / 속성 / 클래스 | 용도 |
|---|---|---|
| 공통·네비게이션 | `#siteHeader`, `#sideNav`, `#menu`, `#pageGate`, `#loginGate` | 상단 헤더, 목차, 모바일 메뉴, 권한 안내 배너 |
| 권한 표시 | `data-member`, `data-guest`, `.member-bar`, `.admin-only` | 로그인 여부·관리자 여부에 따른 화면 표시 제어 |
| 홈·소개 | `#reportGrid`, `#panels`, `#recruitBadge`, `#recBadge`, `#gantt`, `#donutSvg`, `#donutLegend`, `#histSeg`, `#histList`, `#cohortTabs`, `#cohortBody` | 리포트 미리보기, 커리큘럼 패널, 모집 배지/일정, 도넛 차트, 기수 탭 |
| 로그인 | `#loginForm`, `#lgId`, `#lgPw`, `#lgKeep`, `[data-pw="lgPw"]` | 로그인 제출, 비밀번호 보기 토글, 필드 오류 표시 |
| 회원가입 | `#signupForm`, `#suName`, `#suGen`, `#suTeam`(옵션: `파생상품`, `퀀트`, `IBD`, `리서치`), `#suId`, `#suIdCheck`, `#suPw`, `#suPw2`, `[data-pw="suPw"]`, `[data-pw="suPw2"]`, `#suMail`, `#suAgree`, `#suAgreeErr`, `#suResult` | 중복 확인 결과, 비밀번호 토글/불일치 안내, 4개 팀 가입, 승인 대기 등록 |
| 폼 오류 래퍼 | 위 로그인·회원가입·계정찾기 각 입력칸을 감싸는 `[data-f="<입력id>"]` 안의 `.field__helper` | 입력칸 아래 인라인 안내/오류 표시 |
| 계정 찾기 | `#findIdForm`, `#fiName`, `#fiMail`, `#fiResult`, `#findPwForm`, `#fpId`, `#fpMail`, `#fpResult` | 아이디 찾기, 비밀번호 재설정 요청 |
| 내 정보 수정 | `#editForm`, `#eWho`, `#eName`, `#eGen`, `#eRole`, `#eDept`, `#eCareers`, `#eAdd`, `#ePhoto`, `#eConsent`, `#eSaved`, `#editCard` | 프로필 수정, 사진 업로드, 공개 동의, 실시간 미리보기 |
| 리포트·라운지·관리자 | `#rptTabs`, `#rptSub`, `#rptSeg`, `#rptQ`, `#rptBody`, `#rptEmpty`, `#apBody`, `#apSeg`, `#ivType`, `#ivQ`, `#ivScope`, `#ivList`, `#ivEmpty`, `#ivCount`, `#csType`, `#csQ`, `#csScope`, `#csList`, `#csEmpty`, `#csCount`, `#schFilter`, `#schTitle`, `#schCal`, `#schListTitle`, `#schList` | 리포트 검색/필터, 면접 후기·케이스 스터디, 일정표, 가입 승인 |

> [!TIP]
> 시안 전용 `<aside id="proto">` 패널과 `<script>` 내부의 시안용 가짜 로그인·가입·다운로드 로직은 빌드 시 자동으로 제거됩니다. 시안에서 동작 테스트용으로 유지해도 실제 운영 사이트에서는 중복 실행되지 않습니다.

## 4. 백엔드 API 작업이 별도로 필요한 변경
다음 변경은 `Front/design` 수정만으로 자동 연결되지 않으며, 백엔드(`Back/`) API·DB 스키마·검증 로직 수정이 함께 필요합니다.
- 회원가입·프로필·리포트·게시글 등에 **새로운 입력 필드나 데이터 컬럼** 추가
- **새로운 API 엔드포인트**, 권한 등급, 또는 새로운 동적 페이지/워크플로우 추가
- 기존 4개 팀 코드(`Derivatives`, `Quant`, `IBD`, `Research`) 외의 신규 팀 추가
