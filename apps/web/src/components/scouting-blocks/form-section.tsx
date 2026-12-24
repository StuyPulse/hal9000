import type { ReactNode } from "react";

/** Jump links to each section of a long scouting form. Each entry is [element id, link text]. */
export function SectionJumpNav({ sections }: { sections: readonly (readonly [string, string])[] }) {
  return (
    <nav className="sc-jump" aria-label="Form sections">
      {sections.map(([id, name]) => (
        <a key={id} href={`#${id}`}>
          {name}
        </a>
      ))}
    </nav>
  );
}

/** A titled form section; `actions` sit beside the title (e.g. chips). */
export function FormSection({
  id,
  title,
  actions,
  children,
}: {
  id: string;
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="sc-section" id={id}>
      {actions ? (
        <div className="sc-section-head">
          <h2 className="sc-section-title">{title}</h2>
          <div className="sc-section-actions">{actions}</div>
        </div>
      ) : (
        <h2 className="sc-section-title">{title}</h2>
      )}
      {children}
    </div>
  );
}

/** Scroll a form section into view, respecting reduced motion. */
export function scrollToSection(id: string) {
  window.requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    }),
  );
}
