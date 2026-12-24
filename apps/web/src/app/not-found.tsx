import Link from "next/link";

export const metadata = { title: "Page not found | HAL9000" };

export default function NotFound() {
  return (
    <main className="main" id="main-content">
      <section className="card adm-empty">
        <h1>Page not found</h1>
        <p className="muted">The link may be old, or it belongs to an event you don’t have access to.</p>
        <Link className="button" href="/dashboard">
          Go to Home
        </Link>
      </section>
    </main>
  );
}
