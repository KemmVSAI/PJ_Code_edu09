import { ListChecks, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { PaperDecision } from "@/lib/research-papers";
import type {
  RankResponse,
  RankingComponent,
} from "@/lib/api";

import { DecisionButtons } from "./DecisionButtons";
import {
  DECISION_BADGE_STYLES,
  DECISION_LABELS,
  scoreBarTone,
} from "./research-ui";
import type { ResearchWorkspace } from "./use-research-workspace";

type ScreeningFilter = "all" | "pending" | PaperDecision;

const COMPONENT_LABELS: Record<RankingComponent, string> = {
  semantic: "Semantic",
  keyword: "Keyword (BM25)",
  methodology: "Methodology",
  recency: "Recency",
};

const WEIGHT_PRESETS: Record<RankingComponent, { min: number; max: number; step: number }> = {
  semantic: { min: 0, max: 90, step: 5 },
  keyword: { min: 0, max: 90, step: 5 },
  methodology: { min: 0, max: 90, step: 5 },
  recency: { min: 0, max: 60, step: 5 },
};

const FILTERS: { value: ScreeningFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "include", label: "Include" },
  { value: "exclude", label: "Exclude" },
  { value: "maybe", label: "Maybe" },
];

interface SmartScreeningProps {
  workspace: ResearchWorkspace;
  onSelectPaper: (id: string) => void;
  onGoToSearch: () => void;
}

export function SmartScreening({
  workspace,
  onSelectPaper,
  onGoToSearch,
}: SmartScreeningProps) {
  const {
    collectedPapers,
    decisions,
    setDecision,
    ranking,
    rankingStatus,
    rankingError,
    customWeights,
    setWeights,
    refreshRanking,
    runAIScreening,
    screeningStatus,
    screeningError,
    screenByPaper,
  } = workspace;
  const [filter, setFilter] = useState<ScreeningFilter>("all");
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  // Sắp xếp theo Ranking Engine thật (total_score từ /rank), không theo mock
  const ranked = useMemo(() => {
    if (!ranking) return [...collectedPapers];
    const scoreOf = new Map(ranking.ranked.map((r) => [r.paper_id, r.total_score]));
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
        <div className="max-w-md rounded-xl border border-dashed border-border bg-white p-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
            <ListChecks className="size-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            No papers to screen yet
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Add papers from Academic search. Each one will be scored for
            relevance and receive an AI recommendation.
          </p>
          <Button className="mt-6" onClick={onGoToSearch}>
            Go to academic search
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-4 border-b border-border bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Smart screening
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Review AI relevance scores and recommendations, then record your
              decision for each paper.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-full sm:w-64">
              <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                <span title="Papers the AI has classified (with label + rationale)">
                  AI screened {aiScreenedCount} of {total}
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  Your decision {decidedCount} of {total}
                </span>
              </div>
              <Progress
                value={(decidedCount / total) * 100}
                aria-label="Screening progress"
                className="mt-2 h-2 bg-slate-100"
              />
            </div>
            <Button
              onClick={() => void runAIScreening()}
              disabled={screeningStatus === "loading"}
              title="Chạy AI screening cho toàn bộ Working Set (LLM thật — mỗi paper 1 call, ~30-60s/paper)"
            >
              {screeningStatus === "loading" ? (
                <>
                  <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Screening {aiScreenedCount}/{total}...
                </>
              ) : (
                "Run AI screening"
              )}
            </Button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by decision"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                filter === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white text-slate-700 hover:bg-accent",
              )}
            >
              {label}{" "}
              <span className="tabular-nums opacity-75">{countFor(value)}</span>
            </button>
          ))}
        </div>

        {screeningStatus === "success" && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            ✓ AI screening done for {aiScreenedCount}/{total} papers — each card below
            has an AI label + rationale. Click <strong>Include</strong> on the papers
            you want in the Confirmed Corpus.
          </p>
        )}
        {screeningError && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            AI screening failed: {screeningError}
          </p>
        )}

        <WeightEditor
          ranking={ranking}
          customWeights={customWeights}
          setWeights={setWeights}
          onReset={() => {
            setWeights({}); // rỗng → backend dùng default
            void refreshRanking();
          }}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/50 p-5">
        {visible.length === 0 ? (
          <div className="mx-auto max-w-md rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm text-muted-foreground">
            {filter === "pending"
              ? "Every paper has a decision. Nice work."
              : "No papers are in this group yet."}
          </div>
        ) : (
          <ul className="mx-auto max-w-5xl divide-y divide-border overflow-hidden rounded-xl border border-border bg-white shadow-card">
            {visible.map((paper) => {
              const decision = decisions[paper.id];
              const isExpanded = expandedIds.includes(paper.id);
              return (
                <li
                  key={paper.id}
                  className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_220px]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        {paper.venue} · {paper.year}
                      </span>
                      {decision && (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset",
                            DECISION_BADGE_STYLES[decision],
                          )}
                        >
                          {DECISION_LABELS[decision]}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectPaper(paper.id)}
                      className="mt-1.5 text-left text-base font-semibold leading-snug text-foreground hover:text-primary"
                    >
                      {paper.title}
                    </button>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {paper.authors.join(", ")}
                    </p>

                    <p
                      className={cn(
                        "mt-3 text-sm leading-relaxed text-slate-600",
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
                      {isExpanded ? "Hide abstract" : "Show abstract"}
                    </button>

                    <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/50 px-3 py-2.5">
                      {paper.aiClassification ? (
                        <>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                            <Sparkles className="size-3.5" />
                            AI: {paper.aiClassification}
                            {!decisions[paper.id] &&
                              screenByPaper.get(paper.id)?.review_status ===
                                "Pending Review" && (
                              <span className="ml-auto rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700">
                                awaiting your decision
                                </span>
                            )}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {paper.aiRationale}
                          </p>
                        </>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Sparkles className="size-3.5" />
                          No AI screening yet — click "Run AI screening" above (real LLM call).
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 lg:border-l lg:border-border lg:pl-5">
                    <RelevanceScoreBlock
                      paperId={paper.id}
                      ranking={ranking}
                      rankingStatus={rankingStatus}
                      rankingError={rankingError}
                    />
                    <div>
                      <p className="mb-2 text-xs text-muted-foreground">
                        Your decision
                      </p>
                      <DecisionButtons
                        paperTitle={paper.title}
                        value={decision}
                        onChange={(next) => setDecision(paper.id, next)}
                      />
                      {decision === undefined && paper.aiClassification && (
                        <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
                          AI: {paper.aiClassification}
                          {paper.aiRationale ? ` — ${paper.aiRationale}` : ""}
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
  if (rankingStatus === "loading") {
    return <Skeleton className="h-16 w-full rounded-lg" />;
  }
  if (rankingStatus === "error") {
    return (
      <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
        Ranking failed: {rankingError}
      </p>
    );
  }
  const entry = ranking?.ranked.find((r) => r.paper_id === paperId);
  if (!entry) {
    return (
      <p className="text-xs text-muted-foreground">
        No ranking score for this paper yet.
      </p>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-muted-foreground">
          Relevance score
          {!entry.data_complete && (
            <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700">
              incomplete data
            </span>
          )}
        </span>
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {entry.total_score != null ? entry.total_score : "—"}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn("h-full rounded-full", scoreBarTone(entry.total_score ?? 0))}
          style={{ width: `${entry.total_score ?? 0}%` }}
        />
      </div>
      {/* Breakdown 4 tiêu chí — người dùng hiểu điểm tính thế nào (task 1.5) */}
      <ul className="mt-2 space-y-0.5">
        {entry.components.map((c) => (
          <li key={c.component} className="flex items-center justify-between text-[11px]">
            <span className={c.available ? "text-slate-600" : "text-amber-600"}>
              {COMPONENT_LABELS[c.component]}
              {!c.available && " — incomplete data"}
            </span>
            <span className="tabular-nums text-slate-500">
              {c.score != null ? c.score : "—"}
              <span className="ml-1 text-slate-400">
                ×{Math.round(c.weight_applied * 100)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10px] leading-3 text-slate-400">
        Ranking score is for ordering only — not the reliability of AI Screening.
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
  const defaults = ranking?.weights_default;
  if (!defaults) return null;
  const current = (c: RankingComponent) => customWeights[c] ?? defaults[c];
  const totalPct = Math.round(
    Object.values(defaults).reduce((a, b) => a + b, 0) * 0, // placeholder reset bên dưới
  );
  void totalPct;
  const components: RankingComponent[] = ["semantic", "keyword", "methodology", "recency"];
  const sum = components.reduce((acc, c) => acc + current(c), 0);

  return (
    <div className="rounded-xl border border-border bg-slate-50/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-foreground">
            Ranking weights
          </p>
          <p className="text-[11px] text-muted-foreground">
            Total {Math.round(sum * 100)}% — the backend normalizes to 100% if off.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="size-3.5" /> Reset
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {components.map((c) => (
          <label key={c} className="block">
            <span className="flex items-baseline justify-between text-[11px] text-muted-foreground">
              {COMPONENT_LABELS[c]}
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
                  ...customWeights,
                  [c]: Number(e.target.value) / 100,
                })
              }
              aria-label={`${COMPONENT_LABELS[c]} weight`}
              className="mt-1 w-full accent-indigo-600"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
