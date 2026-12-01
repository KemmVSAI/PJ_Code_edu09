import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface CollapsiblePanelProps {
  side: "left" | "right";
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function CollapsiblePanel({
  side,
  title,
  open,
  onOpenChange,
  className,
  children,
}: CollapsiblePanelProps) {
  const { t } = useTranslation();
  const isLeft = side === "left";
  const CollapseIcon = isLeft ? ChevronLeft : ChevronRight;
  const borderClass = isLeft ? "border-r" : "border-l";
  const [detailWidth, setDetailWidth] = useState(288);
  const dragStart = useRef<{ x: number; width: number } | null>(null);

  const resizeTo = (width: number) =>
    setDetailWidth(Math.min(640, Math.max(288, width)));

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { x: event.clientX, width: detailWidth };
  };

  const moveResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    resizeTo(dragStart.current.width + dragStart.current.x - event.clientX);
  };

  if (!open) {
    return (
      <aside
        aria-label={title}
        className={cn(
          "flex w-14 shrink-0 flex-col items-center gap-4 border-border bg-card py-4",
          borderClass,
          className,
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onOpenChange(true)}
          aria-label={`${title} — ${t("common.open")}`}
        >
          {isLeft ? (
            <ChevronRight className="size-4" />
          ) : (
            <ChevronLeft className="size-4" />
          )}
        </Button>
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground [writing-mode:vertical-rl]">
          {title}
        </span>
      </aside>
    );
  }

  return (
    <aside
      aria-label={title}
      style={isLeft ? undefined : { width: detailWidth }}
      className={cn(
        "relative flex w-72 shrink-0 flex-col border-border bg-card",
        borderClass,
        className,
      )}
    >
      {!isLeft && (
        <div
          role="separator"
          aria-label={t("researchChat.resizeDetails")}
          aria-orientation="vertical"
          aria-valuemin={288}
          aria-valuemax={640}
          aria-valuenow={detailWidth}
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={() => {
            dragStart.current = null;
          }}
          onPointerCancel={() => {
            dragStart.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") resizeTo(detailWidth + 24);
            else if (event.key === "ArrowRight") resizeTo(detailWidth - 24);
            else if (event.key === "Home") resizeTo(288);
            else if (event.key === "End") resizeTo(640);
            else return;
            event.preventDefault();
          }}
          className="absolute inset-y-0 left-0 z-10 flex w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center text-muted-foreground hover:text-primary focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical
            className="size-4 rounded bg-card shadow-sm"
            aria-hidden="true"
          />
        </div>
      )}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => onOpenChange(false)}
          aria-label={`${title} — ${t("common.close")}`}
        >
          <CollapseIcon className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  );
}
