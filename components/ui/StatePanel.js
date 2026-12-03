import Link from "next/link";
import NavIcon from "@/components/ui/NavIcon";
import styles from "./StatePanel.module.css";

// Figma "States" (80 No internet, 81 Not found, 82 No results, 83 Error) and
// Desktop · Page not found. One owner for every full-page or in-list state:
// a mark, one line of explanation and one clear next step.
//   mark="bridge"  the Daraja bridge drawing (page not found)
//   any NavIcon name ("public", "tune", "error", "search") in a mint circle
// The action is a link (actionHref) or a button (onAction, client callers).
export default function StatePanel({
  title,
  text,
  mark = "bridge",
  actionHref = "/jobs",
  actionLabel,
  onAction = null,
  secondary = null,
  as: Tag = "section",
  role,
}) {
  return (
    <Tag className={styles.state} id={Tag === "main" ? "main-content" : undefined} role={role}>
      {mark === "bridge" ? (
        <span className={styles.mark} aria-hidden="true">
          <svg viewBox="0 0 120 80" focusable="false">
            <path d="M8 58h104" />
            <path d="M16 58c10-24 26-36 44-36" />
            <path d="M104 58c-6-14-14-24-24-30" strokeDasharray="4 6" />
            <path d="M30 58V44M44 58V32M60 58V22" />
            <circle cx="90" cy="20" r="9" />
            <path d="m96.5 26.5 7 7" />
          </svg>
        </span>
      ) : (
        <span className={styles.icon} aria-hidden="true">
          <span>
            <NavIcon name={mark} size={40} />
          </span>
        </span>
      )}
      {Tag === "main" ? <h1>{title}</h1> : <h2>{title}</h2>}
      <p>{text}</p>
      {actionLabel ? (
        onAction ? (
          <button type="button" className={styles.action} onClick={onAction}>{actionLabel}</button>
        ) : (
          <Link className={styles.action} href={actionHref}>{actionLabel}</Link>
        )
      ) : null}
      {secondary ? <div className={styles.secondary}>{secondary}</div> : null}
    </Tag>
  );
}
