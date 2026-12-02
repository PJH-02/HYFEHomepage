import type { ReactNode } from "react";
import styles from "./AuthoredEditor.module.css";

export function AuthoredEditor({ eyebrow, title, lead, children }: {
  eyebrow: string;
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section className={`block ${styles.section}`} aria-label="글쓰기">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h2 className={styles.title}>{title}</h2>
          {lead ? <p className={styles.lead}>{lead}</p> : null}
          <div className={styles.body}>{children}</div>
        </div>
      </div>
    </section>
  );
}
