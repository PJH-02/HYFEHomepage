import type { PaginatedPostList } from "@/lib/db/post-repository";
import { NOTICE_CATEGORY_OPTIONS } from "@/lib/board-policy/post-categories";
import styles from "./NoticeBoard.module.css";

export function NoticeBoard({ result, query, category, page, isAdmin }: { result: PaginatedPostList; query: string; category: string; page: number; isAdmin: boolean }) {
  const href = (target: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    if (target > 1) params.set("page", String(target));
    const search = params.toString();
    return `/lounge/notices${search ? `?${search}` : ""}`;
  };
  return <section className={`block ${styles.section}`} aria-label="공지 목록"><div className="container rpt">
    <div className={styles.heading}><p className={styles.eyebrow}>HYFE NOTICE</p><h2 className={styles.title} id="noticeBoardTitle">공지</h2><p className={styles.lead}>학회 운영과 주요 안내를 확인하세요.</p></div>
    <form action="/lounge/notices" method="get" className={`rpt-bar ${styles.filters}`}>
      <div className={styles.searchGroup}>
        <label htmlFor="noticeQuery">공지 검색</label>
        <input id="noticeQuery" className="field__control rpt-search" type="search" name="q" defaultValue={query} maxLength={120} />
      </div>
      <div className={styles.actionsGroup}>
        <select className="rpt-scope" name="category" aria-label="공지 분류" defaultValue={category}>
          <option value="">전체 분류</option>
          {NOTICE_CATEGORY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <button className="btn btn--secondary" type="submit">검색</button>
        {isAdmin ? <a className="btn btn--primary" href="/lounge/notices/new">공지 작성</a> : null}
      </div>
    </form>
    {result.posts.length ? <div className="table-wrap"><table className="table rpt-table"><thead><tr><th>제목</th><th>작성일</th></tr></thead><tbody>{result.posts.map(post => <tr key={post.id}><td className="col-title"><a className="table__title" href={`/lounge/notices/${encodeURIComponent(post.id)}`}>{post.title}</a></td><td className="col-date">{post.createdAt.slice(0, 10)}</td></tr>)}</tbody></table></div> : <div className="empty rpt-empty"><h3 className="empty__title">등록된 공지가 없습니다</h3><p className="empty__desc">검색어를 바꾸거나 다음 공지를 기다려 주세요.</p></div>}
    {result.totalPages > 1 ? <nav aria-label="공지 페이지" className={`${styles.pages} rpt-pages`}>{Array.from({ length: result.totalPages }, (_, i) => i + 1).map(n => <a key={n} href={href(n)} aria-current={n === page ? "page" : undefined}>{n}</a>)}</nav> : null}
  </div></section>;
}
