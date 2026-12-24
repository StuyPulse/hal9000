import Link from "next/link";

/** The HAL9000 mark: an ink square with 694 and a red/blue bumper stripe, like the sidebar brand. */
export function AuthMark({ size = "lg" }: { size?: "md" | "lg" }) {
  return (
    <span className={`auth-mark ${size}`} aria-hidden="true">
      694
    </span>
  );
}

/** Centred sign-in style page: brand on top, one panel, legal links below. */
export function AuthFrame({
  children,
  wide = false,
  legal = true,
}: {
  children: React.ReactNode;
  wide?: boolean;
  legal?: boolean;
}) {
  return (
    <main className={`auth-page${wide ? " is-wide" : ""}`}>
      <div className="auth-frame">
        <Link href="/auth/login" className="auth-brand" aria-label="HAL9000 sign in">
          <AuthMark />
          <span>
            HAL9000<small>StuyPulse scouting · 694</small>
          </span>
        </Link>
        {children}
        {legal && (
          <nav className="auth-legal" aria-label="Legal">
            <Link href="/privacy">Privacy</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms">Terms</Link>
          </nav>
        )}
      </div>
    </main>
  );
}
