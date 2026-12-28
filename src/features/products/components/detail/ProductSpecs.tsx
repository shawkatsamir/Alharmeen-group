"use client";

import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { cn } from "@/lib/utils";
import {
  countSpecs,
  visibleSpecGroupIds,
  type SpecGroup,
} from "../../lib/specifications";

/**
 * The one place on the page where every specification is listed.
 *
 * Every row is always in the server HTML. Collapsing only hides whole groups
 * with CSS. An earlier version sliced rows out of the render, so on a 25-spec
 * microwave 13 rows never reached a crawler: exactly the long-tail text
 * ("ميكروويف 36 لتر 1000 وات") the table exists to carry.
 */
export function ProductSpecs({ groups }: { groups: SpecGroup[] }) {
  const visible = visibleSpecGroupIds(groups);
  const collapsible = visible.size < groups.length;
  const hiddenCount = countSpecs(groups.filter((g) => !visible.has(g.id)));
  const [expanded, setExpanded] = useState(false);
  const clipped = collapsible && !expanded;
  const rootRef = useRef<HTMLDivElement>(null);

  const toggle = () => {
    // Collapsing from the bottom of a long table would strand the reader far
    // below it; bring the table's top back into view instead.
    if (expanded) {
      rootRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    setExpanded((v) => !v);
  };

  // Callers already skip rendering when there is nothing, but stay defensive.
  if (groups.length === 0) return null;

  return (
    <div ref={rootRef} className="scroll-mt-[calc(var(--header-h)+1rem)] space-y-6">
      <div className="space-y-6">
        {groups.map((group) => {
          return (
            <section
              key={group.id}
              className={cn(clipped && !visible.has(group.id) && "hidden")}
            >
              <h3 className="mb-3 text-sm font-bold text-muted-foreground">
                {group.label}
              </h3>
              <dl className="border-y border-border">
                {group.entries.map((entry, i) => (
                  <div
                    key={entry.key}
                    className={cn(
                      "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
                      i % 2 === 1 ? "bg-surface-sunken" : "bg-surface-raised",
                    )}
                  >
                    <dt className="text-muted-foreground">{entry.label}</dt>
                    <dd className="font-medium text-foreground">{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
      </div>

      {collapsible && (
        <Button
          variant="outline"
          onClick={toggle}
          aria-expanded={expanded}
          className="w-full sm:w-auto"
        >
          {expanded ? "عرض أقل" : `عرض باقي المواصفات (${hiddenCount})`}
          <ChevronDown
            className={cn("transition-transform", expanded && "rotate-180")}
          />
        </Button>
      )}
    </div>
  );
}
