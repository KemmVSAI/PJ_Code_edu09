import {
  ArrowUp,
  ListChecks,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { PaperDecision } from "@/lib/research-papers";
import {
  translateSourceTexts,
  type RankResponse,
  type RankingComponent,
} from "@/lib/api";

import { DecisionButtons } from "./DecisionButtons";
import { VenueQualityBadges } from "./AcademicSearch";
import {
  DECISION_BADGE_STYLES,
  DECISION_LABEL_KEYS,
  scoreBarTone,
} from "./research-ui";
import type { ResearchWorkspace } from "./use-research-workspace";

type ScreeningFilter = "all" | "pending" | PaperDecision;

const COMPONENT_LABEL_KEYS: Record<RankingComponent, string> = {
  semantic: "screening.componentSemantic",
  keyword: "screening.componentKeyword",
  methodology: "screening.componentMethodology",
  recency: "screening.componentRecency",
};

const WEIGHT_PRESETS: Record<
  RankingComponent,
  { min: number; max: number; step: number }
> = {
  semantic: { min: 0, max: 90, step: 5 },
  keyword: { min: 0, max: 90, step: 5 },
  methodology: { min: 0, max: 90, step: 5 },
  recency: { min: 0, max: 60, step: 5 },
};

const FILTERS: { value: ScreeningFilter; labelKey: string }[] = [
  { value: "all", labelKey: "screening.filterAll" },
  { value: "pending", labelKey: "screening.filterPending" },
  { value: "include", labelKey: "screening.filterInclude" },
  { value: "exclude", labelKey: "screening.filterExclude" },
  { value: "maybe", labelKey: "screening.filterMaybe" },
];

interface SmartScreeningProps {
  workspace: ResearchWorkspace;
  sessionId: string;
  onSelectPaper: (id: string) => void;
  onGoToSearch: () => void;
}

export function SmartScreening({
  workspace,
  sessionId,
  onSelectPaper,
  onGoToSearch,
}: SmartScreeningProps) {
  const { t, language } = useTranslation();
  const [translatedReasons, setTranslatedReasons] = useState<
    Record<string, { source: string; text: string }>
  >({});
  const {
    collectedPapers,
    decisions,
    setDecision,
    ranking,
    rankingStatus,
    rankingError,
    customWeights,
    setWeights,
    runAIScreening,
    screeningStatus,
    screeningError,
    screenByPaper,
  } = workspace;
  const [filter, setFilter] = useState<ScreeningFilter>("all");
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const backToTopVisible = useRef(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const handleScroll = (scrollTop: number) => {
    const visible = scrollTop > 240;
    if (backToTopVisible.current === visible) return;
    backToTopVisible.current = visible;
    setShowBackToTop(visible);
  };

  // Sắp xếp theo Ranking Engine thật (total_score từ /rank), không theo mock
  const ranked = useMemo(() => {
    if (!ranking) return [...collectedPapers];
    const scoreOf = new Map(
      ranking.ranked.map((r) => [r.paper_id, r.total_score]),
    );
    return [...collectedPapers].sort((a, b) => {
      const sa = scoreOf.get(a.id);
      const sb = scoreOf.get(b.id);
      // Paper thiếu dữ kiện (null) xuống cuối, giữ ổn định
      if (sa == null && sb == null) return 0;
      if (sa == null) return 1;
      if (sb == null) return -1;
      return sb - sa;
    });
  }, [collectedPapers, ranking]);

  const reasonsToTranslate = ranked.filter(
    (paper) =>
      language === "vi" &&
      paper.aiRationale &&
      !/[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i.test(paper.aiRationale) &&
      translatedReasons[paper.id]?.source !== paper.aiRationale,
  );
  const reasonsKey = JSON.stringify(
    reasonsToTranslate.map((paper) => [paper.id, paper.aiRationale]),
  );

  useEffect(() => {
    if (!reasonsToTranslate.length) return;
    let cancelled = false;
    void translateSourceTexts(
      sessionId,
      reasonsToTranslate.map((paper) => paper.aiRationale),
    )
      .then((values) => {
        if (cancelled) return;
        setTranslatedReasons((current) => {
          const next = { ...current };
          reasonsToTranslate.forEach((paper, index) => {
            next[paper.id] = { source: paper.aiRationale, text: values[index] };
          });
          return next;
        });
      })
      .catch((error: unknown) =>
        console.warn("Không thể dịch lý do sàng lọc", error),
      );
    return () => {
      cancelled = true;
    };
  }, [sessionId, reasonsKey]);

  const classificationLabel = (label: string | null) => {
    if (!label) return "";
    if (language !== "vi") return label;
    return (
      (
        {
          Relevant: "Liên quan",
          "Partially Relevant": "Liên quan một phần",
          "Not Relevant": "Không liên quan",
          "Insufficient Evidence": "Chưa đủ bằng chứng",
        } as Record<string, string>
      )[label] || label
    );
  };
  const rationaleFor = (paper: (typeof ranked)[number]) =>
    language === "vi" &&
    translatedReasons[paper.id]?.source === paper.aiRationale
      ? translatedReasons[paper.id].text
      : paper.aiRationale;

  // AI screened = classification_status completed (trạng thái AI, khác quyết định người)
  const aiScreenedCount = collectedPapers.filter((p) => {
    const s = screenByPaper.get(p.id);
    return s && s.classification_status === "completed";
  }).length;

  const countFor = (value: ScreeningFilter) =>
    ranked.filter((paper) => {
      if (value === "all") return true;
      if (value === "pending") return !decisions[paper.id];
      return decisions[paper.id] === value;
    }).length;

  const total = ranked.length;
  const decidedCount = total - countFor("pending");
  const visible = ranked.filter((paper) => {
    if (filter === "all") return true;
    if (filter === "pending") return !decisions[paper.id];
    return decisions[paper.id] === filter;
  });

  const toggleAbstract = (id: string) =>
    setExpandedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );

  if (total === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-md rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
            <ListChecks className="size-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            {t("screening.emptyNoPapers")}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t("screening.emptyNoPapersHint")}
          </p>
          <Button className="mt-6" onClick={onGoToSearch}>
            {t("screening.goToSearch")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="@container relative min-h-0 min-w-0 flex-1">
      {/* Vai trò tab (FB-04): Screening = quyết định Include/Exclude trên toàn tập */}
      <p className="border-b border-border bg-muted/40 px-5 py-1.5 text-xs text-muted-foreground">
        {t("screening.roleNote")}
      </p>
      <div
        ref={scrollRef}
        onScroll={(event) => handleScroll(event.currentTarget.scrollTop)}
        className="h-full min-w-0 overflow-y-auto overscroll-contain"
      >
        <div className="space-y-4 border-b border-border bg-card p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                {t("screening.title")}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("screening.description")}
              </p>
            </div>
            {/* Chưa Run AI Screening nhưng đã click decision (audit 30/11): BE
              404 "not been screened" — banner giải thích thay vì im lặng */}
            {total > 0 && aiScreenedCount === 0 && decidedCount > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-2.5 text-xs text-warning-soft-foreground">
                <span>{t("screening.screenFirstWarning")}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void runAIScreening()}
                  disabled={screeningStatus === "loading"}
                >
                  {screeningStatus === "loading" ? (
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  {t("screening.runAIScreening")}
                </Button>
              </div>
            )}
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="w-full min-w-0 sm:w-64">
                <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                  <span title={t("screening.runAIScreeningTitle")}>
                    {t("screening.aiScreenedOf", {
                      done: aiScreenedCount,
                      total,
                    })}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {t("screening.yourDecisionOf", {
                      done: decidedCount,
                      total,
                    })}
                  </span>
                </div>
                <Progress
                  value={(decidedCount / total) * 100}
                  aria-label={t("screening.screeningProgress")}
                  className="mt-2 h-2 bg-muted"
                />
              </div>
              <Button
                className="h-auto min-h-10 whitespace-normal py-2 text-center leading-tight"
                onClick={() => void runAIScreening()}
                disabled={screeningStatus === "loading"}
                title={t("screening.runAIScreeningTitle")}
              >
                {screeningStatus === "loading" ? (
                  <>
                    <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                    {t("screening.screeningRunning", {
                      done: aiScreenedCount,
                      total,
                    })}
                  </>
                ) : (
                  t("screening.runAIScreening")
                )}
              </Button>
            </div>
          </div>

          <div
            role="group"
            aria-label={t("screening.filterByDecision")}
            className="flex flex-wrap gap-2"
          >
            {FILTERS.map(({ value, labelKey }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  filter === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-accent",
                )}
              >
                {t(labelKey)}{" "}
                <span className="tabular-nums opacity-75">
                  {countFor(value)}
                </span>
              </button>
            ))}
          </div>

          {screeningStatus === "success" && (
            <p className="rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-xs text-success-soft-foreground">
              {t("screening.successMessage", { done: aiScreenedCount, total })}
            </p>
          )}
          {screeningError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive-soft-foreground">
              {t("screening.errorMessage", { error: screeningError })}
            </p>
          )}

          <WeightEditor
            ranking={ranking}
            customWeights={customWeights}
            setWeights={setWeights}
            onReset={() => {
              setWeights({}); // rỗng → backend dùng default, tự gọi xếp hạng một lần
            }}
          />
        </div>

        <div className="min-w-0 bg-background/60 px-5 pb-20 pt-5">
          {visible.length === 0 ? (
            <div className="mx-auto max-w-md rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              {filter === "pending"
                ? t("screening.allDecided")
                : t("screening.emptyGroup")}
            </div>
          ) : (
            <ul className="mx-auto max-w-5xl divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
              {visible.map((paper) => {
                const decision = decisions[paper.id];
                const isExpanded = expandedIds.includes(paper.id);
                return (
                  <li
                    key={paper.id}
                    className="grid min-w-0 gap-5 p-5 @min-[800px]:grid-cols-[minmax(0,1fr)_220px]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          {paper.venue} · {paper.year}
                        </span>
                        <VenueQualityBadges paper={paper} />
                        {decision && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset",
                              DECISION_BADGE_STYLES[decision],
                            )}
                          >
                            {t(DECISION_LABEL_KEYS[decision])}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectPaper(paper.id)}
                        className="mt-1.5 break-words text-left text-base font-semibold leading-snug text-foreground hover:text-primary"
                      >
                        {paper.title}
                      </button>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {paper.authors.join(", ")}
                      </p>

                      <p
                        className={cn(
                          "mt-3 text-sm leading-relaxed text-muted-foreground",
                          !isExpanded && "line-clamp-2",
                        )}
                      >
                        {paper.abstract}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleAbstract(paper.id)}
                        aria-expanded={isExpanded}
                        className="mt-1 text-xs font-medium text-primary hover:underline"
                      >
                        {isExpanded
                          ? t("screening.hideAbstract")
                          : t("screening.showAbstract")}
                      </button>

                      <div className="mt-3 rounded-lg border border-info/30 bg-info-soft px-3 py-2.5">
                        {paper.aiClassification ? (
                          <>
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-info-soft-foreground">
                              <Sparkles className="size-3.5" />
                              {t("screening.aiLabel", {
                                label: classificationLabel(
                                  paper.aiClassification,
                                ),
                              })}
                              {!decisions[paper.id] &&
                                screenByPaper.get(paper.id)?.review_status ===
                                  "Pending Review" && (
                                  <span className="ml-auto rounded-full bg-warning-soft px-1.5 py-px text-[10px] font-semibold text-warning-soft-foreground ring-1 ring-inset ring-warning/30">
                                    {t("screening.awaitingDecision")}
                                  </span>
                                )}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                              {rationaleFor(paper)}
                            </p>
                          </>
                        ) : (
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Sparkles className="size-3.5" />
                            {t("screening.noAIScreeningYet")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4 lg:border-l lg:border-border lg:pl-5">
                      <RelevanceScoreBlock
                        paperId={paper.id}
                        ranking={ranking}
                        rankingStatus={rankingStatus}
                        rankingError={rankingError}
                      />
                      <div>
                        <p className="mb-2 text-xs text-muted-foreground">
                          {t("paperDetails.yourDecision")}
                        </p>
                        <DecisionButtons
                          paperTitle={paper.title}
                          value={decision}
                          onChange={(next) => setDecision(paper.id, next)}
                        />
                        {decision === undefined && paper.aiClassification && (
                          <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
                            {t("screening.aiLabel", {
                              label: classificationLabel(
                                paper.aiClassification,
                              ),
                            })}
                            {paper.aiRationale
                              ? ` — ${rationaleFor(paper)}`
                              : ""}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      {showBackToTop && (
        <Button
          variant="secondary"
          size="sm"
          className="absolute bottom-5 right-5 z-10 shadow-elevated"
          onClick={() =>
            scrollRef.current?.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "auto"
                : "smooth",
            })
          }
        >
          <ArrowUp className="size-4" />
          {t("common.backToTop")}
        </Button>
      )}
    </div>
  );
}

function RelevanceScoreBlock({
  paperId,
  ranking,
  rankingStatus,
  rankingError,
}: {
  paperId: string;
  ranking: RankResponse | null;
  rankingStatus: "idle" | "loading" | "success" | "error";
  rankingError: string | null;
}) {
  const { t } = useTranslation();
  if (rankingStatus === "loading") {
    return <Skeleton className="h-16 w-full rounded-lg" />;
  }
  if (rankingStatus === "error") {
    return (
      <p className="rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive-soft-foreground">
        {t("screening.rankingFailed", { error: rankingError ?? "" })}
      </p>
    );
  }
  const entry = ranking?.ranked.find((r) => r.paper_id === paperId);
  if (!entry) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("screening.noRankingYet")}
      </p>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-muted-foreground">
          {t("screening.relevanceScore")}
          {!entry.data_complete && (
            <span className="ml-1.5 rounded-full bg-warning-soft px-1.5 py-px text-[10px] font-semibold text-warning-soft-foreground ring-1 ring-inset ring-warning/30">
              {t("screening.incompleteData")}
            </span>
          )}
        </span>
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {entry.total_score != null ? entry.total_score : "—"}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            scoreBarTone(entry.total_score ?? 0),
          )}
          style={{ width: `${entry.total_score ?? 0}%` }}
        />
      </div>
      {/* Breakdown 4 tiêu chí — người dùng hiểu điểm tính thế nào (task 1.5) */}
      <ul className="mt-2 space-y-0.5">
        {entry.components.map((c) => (
          <li
            key={c.component}
            className="flex items-center justify-between text-[11px]"
          >
            <span
              className={cn(
                c.available
                  ? "text-muted-foreground"
                  : "text-warning-soft-foreground",
              )}
            >
              {t(COMPONENT_LABEL_KEYS[c.component])}
              {!c.available && ` — ${t("screening.incompleteData")}`}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {c.score != null ? c.score : "—"}
              <span className="ml-1 opacity-60">
                ×{Math.round(c.weight_applied * 100)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10px] leading-3 text-muted-foreground/80">
        {t("screening.rankingDisclaimer")}
      </p>
    </div>
  );
}

function WeightEditor({
  ranking,
  customWeights,
  setWeights,
  onReset,
}: {
  ranking: RankResponse | null;
  customWeights: Partial<Record<RankingComponent, number>>;
  setWeights: (w: Partial<Record<RankingComponent, number>>) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const defaults = ranking?.weights_default;
  if (!defaults) return null;
  const current = (c: RankingComponent) => customWeights[c] ?? defaults[c];
  const components: RankingComponent[] = [
    "semantic",
    "keyword",
    "methodology",
    "recency",
  ];
  const sum = components.reduce((acc, c) => acc + current(c), 0);

  return (
    <div className="rounded-xl border border-border bg-muted/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-foreground">
            {t("screening.weightsTitle")}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {t("screening.weightsTotal", { total: Math.round(sum * 100) })}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="size-3.5" /> {t("common.reset")}
        </Button>
      </div>
      <div className="grid gap-3 @min-[560px]:grid-cols-2 @min-[900px]:grid-cols-4">
        {components.map((c) => (
          <label key={c} className="min-w-0">
            <span className="flex items-baseline justify-between text-[11px] text-muted-foreground">
              {t(COMPONENT_LABEL_KEYS[c])}
              <span className="font-semibold tabular-nums text-foreground">
                {Math.round(current(c) * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={WEIGHT_PRESETS[c].min}
              max={WEIGHT_PRESETS[c].max}
              step={WEIGHT_PRESETS[c].step}
              value={Math.round(current(c) * 100)}
              onChange={(e) =>
                setWeights({
                  ...defaults,
                  ...customWeights,
                  [c]: Number(e.target.value) / 100,
                })
              }
              aria-label={t("screening.weightAria", {
                component: t(COMPONENT_LABEL_KEYS[c]),
              })}
              className="mt-1 w-full accent-primary"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
