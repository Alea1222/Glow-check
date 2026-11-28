// One section of a long page (product page, shelf picker, routine fit).
// On phones each section is set off by a thick neutral gap, so the page reads as separate blocks
// instead of one long run of text. On wider screens a hairline is enough. Same white ground either way:
// the gap is spacing, not a colored box.

export function Section({
  id,
  title,
  sub,
  aside,
  label,
  className = '',
  children,
}: {
  id?: string;
  title: string;
  sub?: React.ReactNode;
  /** Small summary on the right of the title, e.g. "4.4★" or "2 stores". */
  aside?: React.ReactNode;
  /** Accessible name when it differs from the title. */
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-label={label ?? title} className={`section-block scroll-mt-14 px-4 py-7 md:scroll-mt-6 md:px-0 ${className}`}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="h2">{title}</h2>
          {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
        </div>
        {aside && <div className="shrink-0 text-right">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
