import type { ReactNode } from "react";
import styles from "./AuthoredArticle.module.css";

export function AuthoredArticle({ eyebrow, title, metadata, children, backHref, backLabel = "목록으로", editHref, actions }: {
  eyebrow: string; title: string; metadata: ReactNode; children: ReactNode; backHref: string; backLabel?: string; editHref?: string; actions?: ReactNode;
}) {
  return <section className={`block ${styles.section}`} aria-label="게시글 상세"><div className="container">
    <article className={styles.article}>
      <p className={styles.eyebrow}>{eyebrow}</p><h2 className={styles.title}>{title}</h2>
      {metadata ? <div className={styles.metadata}>{metadata}</div> : null}
      <div className={styles.content}>{children}</div>
      <nav className={styles.actions} aria-label="게시글 작업"><a className="btn btn--secondary" href={backHref}>목록</a>{editHref && <a className="btn btn--secondary" href={editHref}>수정</a>}{actions}</nav>
    </article><div className={styles.bottom}><a className="btn btn--secondary" href={backHref}>{backLabel}</a></div></div></section>;
}
