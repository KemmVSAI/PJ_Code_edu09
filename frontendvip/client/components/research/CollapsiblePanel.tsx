import { toCssTiming, transition } from "@animate-ui/react/utils/motion";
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

const PANEL_TIMING = toCssTiming(transition.reveal);
const COLLAPSED_WIDTH = 56;
const MIN_WIDTH = 288;
const MAX_WIDTH = 640;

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
  const [detailWidth, setDetailWidth] = useState(MIN_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const dragStart = useRef<{ x: number; width: number } | null>(null);
  const dragWidth = useRef(MIN_WIDTH);
  const resizeFrame = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const collapseButtonRef = useRef<HTMLButtonElement>(null);

  const clampWidth = (width: number) =>
    Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

  const resizeTo = (width: number) => {
    dragWidth.current = clampWidth(width);
    setDetailWidth(dragWidth.current);
  };

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { x: event.clientX, width: detailWidth };
    dragWidth.current = detailWidth;
    setIsResizing(true);
  };

  const moveResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    dragWidth.current = clampWidth(
      dragStart.current.width + dragStart.current.x - event.clientX,
    );
    if (resizeFrame.current !== null) return;
    resizeFrame.current = requestAnimationFrame(() => {
      panelRef.current?.style.setProperty("width", `${dragWidth.current}px`);
      resizeFrame.current = null;
    });
  };

  const stopResize = () => {
    if (!dragStart.current) return;
    if (resizeFrame.current !== null) cancelAnimationFrame(resizeFrame.current);
    resizeFrame.current = null;
    panelRef.current?.style.setProperty("width", `${dragWidth.current}px`);
    dragStart.current = null;
    setDetailWidth(dragWidth.current);
    setIsResizing(false);
  };

  const setOpenFromButton = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    requestAnimationFrame(() => {
      (nextOpen ? collapseButtonRef : expandButtonRef).current?.focus();
    });
  };

  return (
    <aside
      ref={panelRef}
      aria-label={title}
      data-state={open ? "expanded" : "collapsed"}
      style={{
        width: open
          ? isLeft
            ? MIN_WIDTH
            : isResizing
              ? dragWidth.current
              : detailWidth
          : COLLAPSED_WIDTH,
        transition: isResizing
          ? "none"
          : `width ${PANEL_TIMING.duration}ms ${PANEL_TIMING.easing}`,
      }}
      className={cn(
        "relative min-h-0 shrink-0 border-border bg-card motion-reduce:!transition-none",
        borderClass,
        className,
      )}
    >
      <div
        aria-hidden={open}
        inert={open}
        className={cn(
          "absolute inset-0 flex flex-col items-center gap-4 overflow-hidden py-4 transition-[opacity,transform] duration-200 motion-reduce:transform-none",
          open
            ? "pointer-events-none -translate-x-2 opacity-0"
            : "translate-x-0 opacity-100",
        )}
      >
        <Button
          ref={expandButtonRef}
          variant="ghost"
          size="icon"
          onClick={() => setOpenFromButton(true)}
          aria-expanded={open}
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
      </div>

      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(
          "absolute inset-0 flex min-h-0 min-w-0 flex-col overflow-hidden transition-[opacity,transform] duration-200 motion-reduce:transform-none",
          open
            ? "translate-x-0 opacity-100 delay-75"
            : "pointer-events-none opacity-0 delay-0",
          !open && (isLeft ? "-translate-x-3" : "translate-x-3"),
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <h2 className="truncate text-sm font-semibold text-foreground">
            {title}
          </h2>
          <Button
            ref={collapseButtonRef}
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={() => setOpenFromButton(false)}
            aria-expanded={open}
            aria-label={`${title} — ${t("common.close")}`}
          >
            <CollapseIcon className="size-4" />
          </Button>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
      </div>

      {!isLeft && open && (
        <div
          role="separator"
          aria-label={t("researchChat.resizeDetails")}
          aria-orientation="vertical"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          aria-valuenow={detailWidth}
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={stopResize}
          onPointerCancel={stopResize}
          onLostPointerCapture={stopResize}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") resizeTo(detailWidth + 24);
            else if (event.key === "ArrowRight") resizeTo(detailWidth - 24);
            else if (event.key === "Home") resizeTo(MIN_WIDTH);
            else if (event.key === "End") resizeTo(MAX_WIDTH);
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
    </aside>
  );
}
