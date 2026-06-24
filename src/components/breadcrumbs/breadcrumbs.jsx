import React from "react";
import { ChevronRight, Home } from "lucide-react";

export default function Breadcrumbs({
  items = [],
  onNavigate,
  className = "",
}) {
  const visibleItems = items.filter((item) => item?.label);

  if (!visibleItems.length) {
    return null;
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className={`overflow-x-auto ${className}`.trim()}
    >
      <ol className="inline-flex min-h-12 max-w-full items-center gap-2 px-1 py-2">
        {visibleItems.map((item, index) => {
          const isFirst = index === 0;
          const isLast = index === visibleItems.length - 1;
          const canNavigate = Boolean(item.path && onNavigate && !isLast);
          const chipClassName = [
            "inline-flex h-8 max-w-[180px] shrink-0 items-center gap-1.5 truncate rounded-full px-2 text-[11px] font-semibold leading-none transition",
            isLast
              ? "text-slate-950"
              : "text-slate-600",
            canNavigate ? "hover:text-teal-700" : "",
          ].filter(Boolean).join(" ");

          const content = (
            <>
              {isFirst ? <Home size={14} className="shrink-0 text-slate-400" /> : null}
              <span className="truncate">{item.label}</span>
            </>
          );

          return (
            <React.Fragment key={`${item.label}-${index}`}>
              {index > 0 ? (
                <li aria-hidden="true" className="flex shrink-0 items-center">
                  <ChevronRight size={14} className="text-slate-300" />
                </li>
              ) : null}
              <li className="flex shrink-0 items-center">
                {canNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className={`${chipClassName} border-0`}
                  >
                    {content}
                  </button>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={chipClassName}
                    title={item.label}
                  >
                    {content}
                  </span>
                )}
              </li>
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
