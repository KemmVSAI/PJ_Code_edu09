import * as Tooltip from "@radix-ui/react-tooltip";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X, FileText, PanelRightOpen } from "lucide-react";
import { useTranslation } from "@/i18n";
import type { Citation } from "./citation";

export function CitationPreview({
  source,
  onOpen,
}: {
  source: Citation;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { paper, title, index, quotes } = source;
  const marker = `[P${index}]`;
  const excerpt = quotes[0] || paper?.abstract;
  const byline = [paper?.authors?.[0], paper?.venue, paper?.year]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tooltip.Root delayDuration={160}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className="rounded font-medium text-primary underline underline-offset-2 hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          onClick={onOpen}
          aria-label={t("reviewExport.openCitation", { marker })}
        >
          {marker}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={
            typeof window !== "undefined" && window.innerWidth < 720
              ? "top"
              : "right"
          }
          sideOffset={9}
          collisionPadding={12}
          hideWhenDetached
          className="z-[80] w-[min(21rem,calc(100vw-24px))] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <FileText className="size-4" />
            {marker}
            {excerpt && (
              <span className="text-muted-foreground">
                {quotes.length
                  ? t("reviewExport.evidencePassage")
                  : t("paperDetails.abstract")}
              </span>
            )}
          </div>
          <p className="mt-2 line-clamp-3 break-words text-sm font-semibold leading-5">
            {title || t("reviewExport.missingCitation")}
          </p>
          {byline && (
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {byline}
            </p>
          )}
          {excerpt && (
            <p className="mt-3 line-clamp-4 break-words border-l-2 border-primary/50 pl-3 text-sm leading-5">
              {quotes.length ? `“${excerpt}”` : excerpt}
            </p>
          )}
          {paper?.doi && (
            <p className="mt-2 truncate text-xs text-muted-foreground">
              DOI {paper.doi}
            </p>
          )}
          <div className="mt-3 flex items-center gap-2 border-t pt-3 text-xs font-medium text-primary">
            <PanelRightOpen className="size-4" />
            {t("reviewExport.citationHint")}
          </div>
          <Tooltip.Arrow className="fill-popover" width={14} height={7} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function EvidencePanel({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const panel = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current!;
    const media = window.matchMedia("(min-width:1280px)");
    const show = () => {
      dialog.close();
      if (media.matches) dialog.show();
      else dialog.showModal();
    };
    const escape = (event: KeyboardEvent) => {
      if (media.matches && event.key === "Escape") onClose();
    };
    show();
    media.addEventListener("change", show);
    document.addEventListener("keydown", escape);
    return () => {
      media.removeEventListener("change", show);
      document.removeEventListener("keydown", escape);
      dialog.close();
    };
  }, [onClose]);
  return (
    <dialog
      ref={panel}
      aria-label={t("reviewExport.evidenceDetails")}
      onCancel={onClose}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-[min(24rem,100vw)] max-w-none shrink-0 overflow-y-auto overscroll-contain border-l bg-card p-4 text-card-foreground backdrop:bg-black/40 xl:relative xl:h-auto xl:w-80"
    >
      <button
        type="button"
        className="absolute right-3 top-3 rounded-md p-2 hover:bg-muted"
        aria-label={t("common.close")}
        onClick={onClose}
      >
        <X className="size-4" />
      </button>
      {children}
    </dialog>
  );
}
