import type { ReactNode } from "react";

interface ProductSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/**
 * Wrapper for the stacked sections of the detail page.
 *
 * Callers are expected to skip rendering entirely when they have no data —
 * this component never renders a heading over nothing, which is what the old
 * "التقييمات قريباً..." tabs did.
 */
export function ProductSection({ id, title, children }: ProductSectionProps) {
  return (
    <section
      id={id}
      // Clears the sticky header on an in-page jump.
      className="scroll-mt-[calc(var(--header-h)+1rem)] rounded-xl border border-border bg-surface-raised p-6 lg:p-8"
    >
      {/* DESIGN.md "inline-start rule": 3px Dealer Blue on the reading side
          of a plain-text heading, never a box. */}
      <h2 className="mb-6 border-s-[3px] border-primary ps-3 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
