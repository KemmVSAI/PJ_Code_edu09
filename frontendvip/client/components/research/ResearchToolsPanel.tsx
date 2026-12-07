import { FileDown, X } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

import { DECISION_BADGE_STYLES, DECISION_LABEL_KEYS } from "./research-ui";
import type { ResearchWorkspace } from "./use-research-workspace";

interface ResearchToolsPanelProps {
  workspace: ResearchWorkspace;
  onSelectPaper: (id: string) => void;
  onNavigate?: () => void;
  sessionId?: string;
}

// Audit UI 01/12: TOOLS nav 6 mục (trùng tab bar giữa) đã xóa — panel trái
// chỉ còn Review & Export + Collected papers + Search history.

export function ResearchToolsPanel({
  workspace,
  onSelectPaper,
  onNavigate,
  sessionId = "",
}: ResearchToolsPanelProps) {
  const { t } = useTranslation();
  const {
    collectedPapers,
    selectedIds,
    decisions,
    activePaper,
    toggleSelected,
    removeFromSession,
    searchHistory,
    clearSearchHistory,
    selectSearchHistory,
    setView,
  } = workspace;

  const selectedCount = collectedPapers.filter((paper) =>
    selectedIds.includes(paper.id),
  ).length;

  // Audit UI 01/12: nav 6 mục TRÙNG 100% với tab bar giữa (bấm chỉ setView)
  // → xóa. Panel trái giờ chỉ còn thứ tab bar KHÔNG có: Review & Export
  // (trang riêng), Collected papers (checkbox chọn context + remove), Search
  // history. Nút "Collected papers → Tìm kiếm" mở tab search khi session rỗng:
  const openSearch = () => {
    setView("search");
    onNavigate?.();
  };

  return (
    <div className="flex flex-col gap-6 p-4">
      <section aria-labelledby="review-export-heading">
        <Link
          to={`/review-export?session=${sessionId}`}
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <FileDown className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">
              {t("toolsPanel.reviewExport")}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {t("toolsPanel.buildFinalOutput")}
            </span>
          </span>
        </Link>
      </section>

      <section aria-labelledby="collected-heading">
        <div className="flex items-baseline justify-between px-1">
          <h3
            id="collected-heading"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {t("toolsPanel.collectedPapers")}
          </h3>
          <span className="text-xs text-muted-foreground">
            {t("toolsPanel.selectedOf", {
              selected: selectedCount,
              total: collectedPapers.length,
            })}
          </span>
        </div>

        {collectedPapers.length === 0 ? (
          <div className="mt-2 rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("toolsPanel.noPapersCollected")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("toolsPanel.noPapersHint")}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={openSearch}
            >
              {t("toolsPanel.openSearch")}
            </Button>
          </div>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {collectedPapers.map((paper) => {
              const decision = decisions[paper.id];
              const isActive = activePaper?.id === paper.id;
              return (
                <li
                  key={paper.id}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60",
                    isActive && "bg-accent",
                  )}
                >
                  <Checkbox
                    className="mt-1"
                    checked={selectedIds.includes(paper.id)}
                    onCheckedChange={() => toggleSelected(paper.id)}
                    aria-label={t("toolsPanel.useInChat", {
                      title: paper.title,
                    })}
                  />
                  <button
                    type="button"
                    onClick={() => onSelectPaper(paper.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground hover:text-primary">
                      {paper.title}
                    </span>
                    <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      {paper.year}
                      {decision && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-px text-[11px] font-semibold ring-1 ring-inset",
                            DECISION_BADGE_STYLES[decision],
                          )}
                        >
                          {t(DECISION_LABEL_KEYS[decision])}
                        </span>
                      )}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    onClick={() => removeFromSession(paper.id)}
                    aria-label={t("toolsPanel.removeFromSession", {
                      title: paper.title,
                    })}
                  >
                    <X className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-heading">
        <div className="flex items-center justify-between px-1">
          <h3
            id="history-heading"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {t("toolsPanel.searchHistory")}
          </h3>
          {searchHistory.length > 0 && (
            <button
              type="button"
              onClick={clearSearchHistory}
              className="text-xs font-medium text-primary hover:underline"
            >
              {t("common.clear")}
            </button>
          )}
        </div>

        {searchHistory.length === 0 ? (
          <p className="mt-2 px-1 text-xs text-muted-foreground">
            {t("toolsPanel.historyEmpty")}
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {searchHistory.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => {
                    selectSearchHistory(entry.id);
                    setView("search");
                    onNavigate?.();
                  }}
                  className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent"
                >
                  <span className="truncate text-sm font-medium text-foreground">
                    {entry.form.query || t("toolsPanel.allPapers")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("toolsPanel.resultsAt", {
                      count: entry.resultCount,
                      time: entry.ranAt,
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
