import type { ReactNode } from "react";
import styles from "./AuthoredArticle.module.css";

export type ArticleAttachment = { id: string; originalFilename: string };

export function ArticleAttachments({ attachments }: { attachments: ArticleAttachment[] }): ReactNode {
  if (!attachments.length) return null;
  return <section aria-label="첨부파일"><h3>첨부파일</h3><ul className={styles.attachments}>
    {attachments.map((attachment) => <li key={attachment.id}><a href={`/api/attachments/${encodeURIComponent(attachment.id)}/download`}>{attachment.originalFilename} 다운로드</a></li>)}
  </ul></section>;
}
