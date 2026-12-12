import Link from "next/link";
export function Empty({
  icon,
  title,
  href,
  label,
}: {
  icon: React.ReactNode;
  title: string;
  href: string;
  label: string;
}) {
  return (
    <div className="empty-state">
      {icon}
      <h2>{title}</h2>
      <Link className="button" href={href}>
        {label}
      </Link>
    </div>
  );
}
