import styles from "./AuthoredWriteAction.module.css";

export function AuthoredWriteAction({ href, label }: { href: string; label: string }) {
  return <a className={`btn btn--primary ${styles.action}`} href={href}>{label}</a>;
}
