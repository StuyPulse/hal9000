import Link from "next/link";

type Alliance = "red" | "blue" | null | undefined;

/** A team number drawn as a padded bumper, the same as the phone app. Red or blue only when the team is on that alliance. */
export function TeamTag({
  number,
  alliance,
  size = "md",
  href,
  label,
}: {
  number: number | string;
  alliance?: Alliance;
  size?: "sm" | "md" | "lg";
  href?: string;
  label?: string;
}) {
  const className = `team-tag ${size}${alliance ? ` ${alliance}` : ""}`;
  const name = label ?? `Team ${number}${alliance ? `, ${alliance} alliance` : ""}`;
  return href ? (
    <Link className={className} href={href} aria-label={name}>
      {number}
    </Link>
  ) : (
    <span className={className} aria-label={name} role="img">
      {number}
    </span>
  );
}
