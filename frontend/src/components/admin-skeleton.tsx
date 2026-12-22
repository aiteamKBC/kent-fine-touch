import styles from "./admin-skeleton.module.css";

// Grey placeholders shown while a dashboard section loads its data, in the
// shape of what is coming: list rows, a settings form, or one short value.
// The label is read by screen readers only.
export function AdminSkeleton({
  kind,
  label,
  count,
  className = "",
}: {
  kind: "rows" | "form" | "inline";
  label: string;
  count?: number;
  // The section's own spacing, when the placeholder sits where its notice did.
  className?: string;
}) {
  if (kind === "inline") {
    return (
      <span className={styles.inline} role="status" aria-label={label}>
        <span className={styles.bone} aria-hidden="true" />
      </span>
    );
  }
  const n = count ?? (kind === "rows" ? 5 : 3);
  return (
    <div className={`${styles[kind]} ${className}`} role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: n }, (_, i) =>
        kind === "rows" ? (
          <div key={i} className={styles.row} aria-hidden="true">
            <span className={`${styles.bone} ${styles.short}`} />
            <span className={`${styles.bone} ${styles.grow}`} />
            <span className={`${styles.bone} ${styles.medium}`} />
            <span className={`${styles.bone} ${styles.pill}`} />
          </div>
        ) : (
          <div key={i} className={styles.field} aria-hidden="true">
            <span className={`${styles.bone} ${styles.label}`} />
            <span className={`${styles.bone} ${styles.input}`} />
          </div>
        ),
      )}
    </div>
  );
}
