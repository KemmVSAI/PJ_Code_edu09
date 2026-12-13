import { invalidYearRange, swapYears } from "@/lib/research-papers";
import {
  AlertCircle,
  Check,
  Loader2,
  ChevronDown,
  ExternalLink,
  FileText,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { translate, useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { RESEARCH_DOMAINS } from "@/lib/research-data";
import {
  EMPTY_SEARCH_FORM,
  SEARCH_YEARS,
  type Paper,
  type SearchForm,
} from "@/lib/research-papers";
import { cn } from "@/lib/utils";

import { scoreBarTone } from "./research-ui";
import { LucianEmptySearch } from "./LucianEmptySearch";
import type { ResearchWorkspace } from "./use-research-workspace";

const DOMAIN_LABEL_KEYS: Record<(typeof RESEARCH_DOMAINS)[number], string> = {
  "Medicine & Health": "domains.medicineHealth",
  "Computer Science": "domains.computerScience",
  "Environmental Science": "domains.environmentalScience",
  Psychology: "domains.psychology",
  Economics: "domains.economics",
  Engineering: "domains.engineering",
};

interface AcademicSearchProps {
  workspace: ResearchWorkspace;
  sessionTopic: string;
  onSelectPaper: (id: string) => void;
  /** Bấm Preview PDF → mở PdfViewerModal (lazy — chỉ fetch khi bấm). */
  onPreviewPdf: (paper: Paper) => void;
}

function countActiveFilters(form: SearchForm) {
  return [
    form.yearFrom !== "all",
    form.yearTo !== "all",
    form.author.trim() !== "",
    form.domain !== "all",
  ].filter(Boolean).length;
}

/** Badge Open/Closed access + hạng venue (A-star/A/Q1/Q2) — chỉ hiện khi có dữ liệu thật.
 *  'unknown'/'unranked' không hiện gì: không suy diễn hạng (invariant không bịa).
 *  Tooltip giải thích: title attribute (desktop hover) + focusable/tabIndex
 *  (mobile tap dài / bàn phím). Nguồn xếp hạng ghi rõ — không gắn sai nguồn. */
export function VenueQualityBadges({ paper }: { paper: Paper }) {
  if (paper.openAccess === "unknown" && paper.venueQuality === "unknown")
    return null;
  const rank = paper.venueQuality;
  const isTop = rank === "A*" || rank === "A" || rank === "Q1";
  const hasRank =
    isTop || rank === "B" || rank === "C" || rank === "Q2" || rank === "Q3";
  const oaTooltip =
    paper.openAccess === "open"
      ? "Open access — toàn văn miễn phí công khai (OpenAlex oa_status: gold/green/hybrid/bronze)"
      : "Close access — chỉ có abstract/trang xuất bản, toàn văn nằm sau paywall (OpenAlex oa_status: closed)";
  // License (liêm chính học thuật — feedback 01/12): chỉ hiện khi OpenAlex
  // trả license thật (cc-by, cc-by-nc…); rỗng = không rõ, không đoán.
  // translate() module-level — VenueQualityBadges là function thuần không hook.
  const licenseLabel = paper.license?.trim();
  const licenseTooltip = licenseLabel
    ? `${translate("paperDetails.license")}: ${licenseLabel} — ${translate("paperDetails.licenseHint")}`
    : "";
  const rankTooltip =
    rank === "A*" || rank === "A" || rank === "B" || rank === "C"
      ? `Hạng ${rank} theo CORE Conference Ranker (hội nghị khoa học máy tính) — tra từ bảng tĩnh của hệ thống`
      : `${rank} theo Scimago Journal Rank (SJR) — tạp chí thuộc top 25%/50% ngành; tra từ bảng tĩnh của hệ thống`;
  return (
    <span className="flex items-center gap-1.5">
      {paper.openAccess !== "unknown" && (
        <Badge
          variant="outline"
          title={oaTooltip}
          tabIndex={0}
          aria-label={oaTooltip}
          className={
            paper.openAccess === "open"
              ? "cursor-help border-success/30 bg-success-soft text-success-soft-foreground"
              : "cursor-help border-border bg-muted text-muted-foreground"
          }
        >
          {paper.openAccess === "open" ? "Open access" : "Close access"}
        </Badge>
      )}
      {hasRank && (
        <Badge
          variant="outline"
          title={rankTooltip}
          tabIndex={0}
          aria-label={rankTooltip}
          className={
            isTop
              ? "cursor-help border-primary/40 bg-primary/10 font-bold text-primary"
              : "cursor-help border-border bg-muted text-foreground"
          }
        >
          {rank}
        </Badge>
      )}
      {licenseLabel && (
        <Badge
          variant="outline"
          title={licenseTooltip}
          tabIndex={0}
          aria-label={licenseTooltip}
          className="cursor-help border-border bg-muted text-xs uppercase text-muted-foreground"
        >
          {licenseLabel}
        </Badge>
      )}
    </span>
  );
}

function ResultCard({
  paper,
  inSession,
  onToggle,
  onDetails,
  onPreviewPdf,
  screeningState,
  screeningLabel,
  onRetry,
}: {
  paper: Paper;
  inSession: boolean;
  onToggle: () => void;
  onDetails: () => void;
  onPreviewPdf: (paper: Paper) => void;
  screeningState?: "idle" | "loading" | "done" | "error";
  screeningLabel?: string | null;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <article className="research-paper-card rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-elevated">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge
          variant="outline"
          className="border-info/30 bg-info-soft text-info-soft-foreground"
        >
          {paper.domain}
        </Badge>
        <span>
          {paper.venue} · {paper.year}
        </span>
        <VenueQualityBadges paper={paper} />
        <span className="ml-auto tabular-nums">
          {t("search.citationsUnit", { count: paper.citations })}
        </span>
      </div>

      <button
        type="button"
        onClick={onDetails}
        className="mt-3 text-left text-base font-semibold leading-snug text-foreground hover:text-primary"
      >
        {paper.title}
      </button>
      <p className="mt-1 text-sm text-muted-foreground">
        {paper.authors.join(", ")}
      </p>
      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
        {paper.abstract}
      </p>

      {inSession && screeningState === "loading" && (
        <p
          role="status"
          className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          {t("screening.autoRunning")}
        </p>
      )}
      {inSession && screeningState === "error" && (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center gap-2 text-xs text-destructive"
        >
          <span>{screeningLabel || t("screening.autoError")}</span>
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t("screening.retry")}
          </Button>
        </div>
      )}
      {inSession && screeningState === "done" && screeningLabel && (
        <p className="mt-2 flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            <span className="font-semibold">{t("search.suggestLabel")} </span>
            {screeningLabel}
          </span>
        </p>
      )}

      {/* Nguồn toàn văn (yêu cầu PDF 29/11): chỉ hiện nút khi OpenAlex cung cấp —
          không tự tạo URL PDF. Preview PDF = lazy load khi bấm (PdfViewerModal). */}
      {(paper.bestPdfUrl || paper.landingPageUrl) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {paper.bestPdfUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPreviewPdf(paper)}
            >
              <FileText className="size-4" /> {t("search.previewPdf")}
            </Button>
          )}
          {paper.landingPageUrl && (
            <a
              href={paper.landingPageUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="ghost" size="sm">
                <ExternalLink className="size-4" />
                {paper.bestPdfUrl
                  ? t("search.openFullText")
                  : t("search.openExternalLink")}
              </Button>
            </a>
          )}
          {!paper.bestPdfUrl && paper.landingPageUrl && paper.doi && (
            <span className="text-xs text-muted-foreground">
              DOI: {paper.doi}
            </span>
          )}
        </div>
      )}
      {paper.keyFinding ? (
        <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-foreground">
          <span className="font-semibold text-foreground">
            {t("search.keyFindingLabel")}{" "}
          </span>
          {paper.keyFinding}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span title={t("search.openAlexTooltip")}>
            {t("search.openAlexRelevance")}
          </span>
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
            <span
              className={cn(
                "block h-full rounded-full",
                scoreBarTone(paper.relevance),
              )}
              style={{ width: `${Math.min(100, paper.relevance)}%` }}
            />
          </span>
          <span className="font-semibold tabular-nums text-foreground">
            {paper.relevance || "—"}
          </span>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onDetails}>
            {t("search.viewDetails")}
          </Button>
          <Button
            variant={inSession ? "outline" : "default"}
            size="sm"
            onClick={onToggle}
            aria-pressed={inSession}
          >
            {inSession ? (
              <Check className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {inSession ? t("search.inSession") : t("search.addToSession")}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function AcademicSearch({
  workspace,
  sessionTopic,
  onSelectPaper,
  onPreviewPdf,
}: AcademicSearchProps) {
  const { t } = useTranslation();
  const {
    searchForm,
    setSearchForm,
    search,
    runSearch,
    collectedPapers,
    toggleCollected,
    screenByPaper,
    screeningPendingIds,
    screeningErrors,
    retryScreening,
    searchHistory,
    activeSearchId,
    selectSearchHistory,
    removeSearchHistory,
  } = workspace;
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // Số kết quả (feedback 01/12: trước đây FE hardcode 10 — BE schema cho 1–50,
  // PRD scope 50 paper/session; quà free-tier OpenRouter ~50 req/ngày nên cap 50)
  const [maxResults, setMaxResults] = useState(10);
  const [resultSort, setResultSort] = useState<
    "relevance" | "ranking" | "recent" | "open" | "closed"
  >("relevance");
  const isLoading = search.status === "loading";
  const invalidYears = invalidYearRange(searchForm);
  const activeFilters = countActiveFilters(searchForm);

  const updateForm = (patch: Partial<SearchForm>) =>
    setSearchForm({ ...searchForm, ...patch });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!invalidYears && !isLoading) runSearch(searchForm, maxResults);
  };

  const resetFilters = () =>
    setSearchForm({
      ...searchForm,
      yearFrom: EMPTY_SEARCH_FORM.yearFrom,
      yearTo: EMPTY_SEARCH_FORM.yearTo,
      author: "",
      domain: EMPTY_SEARCH_FORM.domain,
    });

  const sessionIds = new Set(collectedPapers.map((paper) => paper.id));
  const sortedResults = useMemo(() => {
    if (activeSearchId === null && resultSort === "relevance") {
      return [...search.results];
    }
    const rankOrder: Record<Paper["venueQuality"], number> = {
      "A*": 0,
      A: 1,
      Q1: 2,
      B: 3,
      Q2: 4,
      C: 5,
      Q3: 6,
      unranked: 7,
      unknown: 8,
    };
    return [...search.results].sort((a, b) => {
      if (resultSort === "recent") {
        return (b.publicationDate || `${b.year ?? 0}`).localeCompare(
          a.publicationDate || `${a.year ?? 0}`,
        );
      }
      if (resultSort === "ranking") {
        return (
          rankOrder[a.venueQuality] - rankOrder[b.venueQuality] ||
          b.relevance - a.relevance
        );
      }
      if (resultSort === "open" || resultSort === "closed") {
        const preferred = resultSort;
        const accessOrder = (value: Paper["openAccess"]) =>
          value === preferred ? 0 : value === "unknown" ? 2 : 1;
        return (
          accessOrder(a.openAccess) - accessOrder(b.openAccess) ||
          b.relevance - a.relevance
        );
      }
      return b.relevance - a.relevance;
    });
  }, [search.results, resultSort, activeSearchId]);

  useEffect(() => {
    if (search.dateSortApplied) setResultSort("recent");
  }, [search.dateSortApplied, search.results]);

  // "Load more" (feedback 01/12): 50 kết quả render hết 1 cột rất dài — hiển
  // thị theo lô 10, nút Load more tăng dần. Reset về 10 khi kết quả đổi
  // (search mới / sort đổi không reset — sort trong 50 cái đã có).
  const [visibleCount, setVisibleCount] = useState(10);
  useEffect(() => {
    setVisibleCount(10); // search mới → hiện 10 đầu
  }, [search.results]);
  const visibleResults = useMemo(
    () => sortedResults.slice(0, visibleCount),
    [sortedResults, visibleCount],
  );
  const hiddenCount = Math.max(0, sortedResults.length - visibleCount);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        onSubmit={handleSubmit}
        className="research-search-form shrink-0 space-y-3 border-b border-border bg-card p-5"
      >
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="relative col-span-2 min-w-0 sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="academic-search-query"
              name="query"
              onKeyDown={(event) => {
                if (
                  (event.ctrlKey || event.metaKey) &&
                  event.key.toLowerCase() === "a" &&
                  !event.altKey
                ) {
                  event.preventDefault();
                  event.currentTarget.select();
                }
              }}
              value={searchForm.query}
              onChange={(event) => updateForm({ query: event.target.value })}
              placeholder={t("search.searchPlaceholder")}
              aria-label={t("search.searchAria")}
              className="h-11 pl-9 sm:h-10"
            />
          </div>
          <Button
            type="submit"
            disabled={isLoading || invalidYears || !searchForm.query.trim()}
            className="h-11 w-full px-5 sm:h-10 sm:w-auto"
          >
            {isLoading ? t("search.searching") : t("search.search")}
          </Button>
          <Select
            value={String(maxResults)}
            onValueChange={(value) => setMaxResults(Number(value))}
          >
            <SelectTrigger
              className="h-11 w-full sm:h-10 sm:w-[130px]"
              aria-label={t("search.maxResultsLabel")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 30, 50].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} {t("search.resultsUnit")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          {t("search.privacyHint")}
        </p>
        <Collapsible
          open={advancedOpen || invalidYears}
          onOpenChange={setAdvancedOpen}
        >
          <div className="flex items-center justify-between">
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2 text-foreground"
              >
                <SlidersHorizontal className="size-4" />
                {t("search.advancedFilters")}
                {activeFilters > 0 && (
                  <Badge className="bg-primary px-1.5">{activeFilters}</Badge>
                )}
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform",
                    advancedOpen && "rotate-180",
                  )}
                />
              </Button>
            </CollapsibleTrigger>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-primary hover:underline"
              >
                {t("search.resetFilters")}
              </button>
            )}
          </div>

          <CollapsibleContent className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="filter-year-from"
                className="text-xs text-muted-foreground"
              >
                {t("search.publishedFrom")}
              </Label>
              <Select
                value={searchForm.yearFrom}
                onValueChange={(value) => updateForm({ yearFrom: value })}
              >
                <SelectTrigger id="filter-year-from" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("search.anyYear")}</SelectItem>
                  {SEARCH_YEARS.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="filter-year-to"
                className="text-xs text-muted-foreground"
              >
                {t("search.publishedTo")}
              </Label>
              <Select
                value={searchForm.yearTo}
                onValueChange={(value) => updateForm({ yearTo: value })}
              >
                <SelectTrigger
                  id="filter-year-to"
                  aria-invalid={invalidYears}
                  aria-describedby={invalidYears ? "year-error" : undefined}
                  className="h-9"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("search.anyYear")}</SelectItem>
                  {SEARCH_YEARS.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {invalidYears && (
                <>
                  <p
                    role="alert"
                    id="year-error"
                    className="text-xs text-destructive"
                  >
                    {t("search.yearError", { year: searchForm.yearFrom })}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSearchForm(swapYears(searchForm))}
                  >
                    {t("search.swapYears")}
                  </Button>
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="filter-author"
                className="text-xs text-muted-foreground"
              >
                {t("search.author")}
              </Label>
              <Input
                id="filter-author"
                value={searchForm.author}
                onChange={(event) => updateForm({ author: event.target.value })}
                placeholder={t("search.authorPlaceholder")}
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="filter-domain"
                className="text-xs text-muted-foreground"
              >
                {t("search.topic")}
              </Label>
              <Select
                value={searchForm.domain}
                onValueChange={(value) => updateForm({ domain: value })}
              >
                <SelectTrigger id="filter-domain" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("search.allTopics")}</SelectItem>
                  {RESEARCH_DOMAINS.map((domain) => (
                    <SelectItem key={domain} value={domain}>
                      {t(DOMAIN_LABEL_KEYS[domain])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </form>

      {searchHistory.length > 0 && (
        <section
          aria-label={t("search.questionFilters")}
          className="shrink-0 border-b border-border bg-card px-5 py-3"
        >
          <p className="mb-2 text-xs font-semibold text-foreground">
            {t("search.questionFilters")}
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <button
              type="button"
              aria-pressed={activeSearchId === null}
              onClick={() => selectSearchHistory(null)}
              className={cn(
                "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeSearchId === null
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground hover:bg-accent",
              )}
            >
              {t("search.allQuestions")}
            </button>
            {searchHistory.map((entry) => (
              <div
                key={entry.id}
                className={cn(
                  "flex max-w-full items-stretch overflow-hidden rounded-full border transition-colors",
                  activeSearchId === entry.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-accent",
                )}
              >
                <button
                  type="button"
                  aria-pressed={activeSearchId === entry.id}
                  aria-label={entry.form.query}
                  title={entry.form.query}
                  onClick={() => selectSearchHistory(entry.id)}
                  className="flex min-h-9 min-w-0 max-w-[min(18rem,65vw)] items-center gap-2 px-3 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="truncate">{entry.form.query}</span>
                  <span className="shrink-0 tabular-nums">
                    {entry.resultCount}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={t("search.removeQuestion", {
                    query: entry.form.query,
                  })}
                  title={t("search.removeQuestion", {
                    query: entry.form.query,
                  })}
                  onClick={() => removeSearchHistory(entry.id)}
                  className="grid min-h-9 min-w-9 place-items-center border-l border-current/15 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Vai trò tab (FB-04): phân biệt Search (tìm + đánh giá sơ bộ) với
          Screening (quyết định Include/Exclude toàn tập) — 1 dòng ngắn. */}
      <p className="hidden shrink-0 border-b border-border bg-muted/40 px-5 py-1.5 text-xs text-muted-foreground sm:block">
        {t("search.roleNote")}
      </p>

      <div className="flex-1 bg-background/60 p-5">
        {search.status === "idle" && (
          <div className="mx-auto max-w-2xl rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
              <Search className="size-5" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              {t("search.idleTitle")}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {t("search.idleDescription")}
            </p>
          </div>
        )}

        {isLoading && (
          <div
            aria-busy="true"
            aria-label={t("search.loadingAria")}
            className="mx-auto max-w-4xl space-y-4"
          >
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-border bg-card p-5"
              >
                <Skeleton className="h-3 w-1/4" />
                <Skeleton className="mt-4 h-5 w-3/4" />
                <Skeleton className="mt-3 h-3 w-1/2" />
                <Skeleton className="mt-4 h-3 w-full" />
              </div>
            ))}
          </div>
        )}

        {search.status === "error" && (
          <div
            role="alert"
            className="mx-auto flex max-w-2xl flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive-soft p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex gap-3">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
              <div>
                <p className="text-sm font-semibold text-destructive-soft-foreground">
                  {t("search.errorTitle")}
                </p>
                <p className="mt-0.5 text-sm text-destructive-soft-foreground">
                  {search.error}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 bg-card"
              disabled={invalidYears}
              onClick={() =>
                search.ranForm && runSearch(search.ranForm, maxResults)
              }
            >
              {t("search.retrySearch")}
            </Button>
          </div>
        )}

        {search.status === "success" &&
          search.results.length > 0 &&
          (search.termSuggestions?.length ?? 0) > 0 && (
            <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <span className="text-xs text-muted-foreground">
                {t("search.termSuggestions")}
              </span>
              {search.termSuggestions?.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="rounded-full border border-border px-3 py-1 text-xs font-medium hover:border-primary/40 hover:bg-accent"
                  onClick={() => {
                    const form = { ...searchForm, query: term };
                    setSearchForm(form);
                    runSearch(form, maxResults);
                  }}
                >
                  {term}
                </button>
              ))}
            </div>
          )}

        {search.status === "success" && search.results.length === 0 && (
          <LucianEmptySearch
            title={t("search.noResultsTitle")}
            description={t("search.noResultsDescription")}
            resetLabel={t("search.resetFilters")}
            showReset={activeFilters > 0}
            suggestions={search.termSuggestions ?? []}
            onReset={resetFilters}
            onSuggestion={(term) => {
              const form = { ...searchForm, query: term };
              setSearchForm(form);
              runSearch(form, maxResults);
            }}
          />
        )}

        {search.status === "success" && search.results.length > 0 && (
          <div className="mx-auto max-w-4xl space-y-4">
            {/* AI-assisted search (quyết định 1): hiện keywords AI đã dịch để
                user kiểm chứng + chips biến thể bấm 1-click search lại. */}
            {(search.interpretedQuery ||
              (search.variations &&
                Object.keys(search.variations).length > 0)) && (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                {search.interpretedQuery && (
                  <p className="text-xs text-muted-foreground">
                    <Sparkles className="mr-1 inline size-3.5 text-primary" />
                    {t("search.aiUnderstood")}{" "}
                    <span className="font-medium text-foreground">
                      {search.interpretedQuery}
                    </span>
                  </p>
                )}
                {search.variations &&
                  Object.keys(search.variations).length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {t("search.tryVariations")}:
                      </span>
                      {(["primary", "broader", "adjacent"] as const).map(
                        (key) => {
                          const value = search.variations?.[key];
                          if (!value || value === search.interpretedQuery)
                            return null;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() =>
                                runSearch(
                                  { ...searchForm, query: value },
                                  maxResults,
                                )
                              }
                              title={t(
                                `search.variation${key[0].toUpperCase()}${key.slice(1)}`,
                              )}
                              className="max-w-full break-words rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary"
                            >
                              {value}
                            </button>
                          );
                        },
                      )}
                    </div>
                  )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {t("search.resultsCount", { count: search.results.length })}
                {search.ranForm?.query && (
                  <>
                    {" "}
                    {t("search.resultsFor", { query: search.ranForm.query })}
                  </>
                )}
              </p>
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="search-result-sort"
                  className="text-xs text-muted-foreground"
                >
                  {t("search.sortBy")}
                </Label>
                <Select
                  value={resultSort}
                  onValueChange={(value) =>
                    setResultSort(value as typeof resultSort)
                  }
                >
                  <SelectTrigger
                    id="search-result-sort"
                    className="h-9 w-[190px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="relevance">
                      {t(
                        activeSearchId === null
                          ? "search.sortSearchOrder"
                          : "search.sortRelevance",
                      )}
                    </SelectItem>
                    <SelectItem value="ranking">
                      {t("search.sortRanking")}
                    </SelectItem>
                    <SelectItem value="recent">
                      {t("search.sortRecent")}
                    </SelectItem>
                    <SelectItem value="open">
                      {t("search.sortOpenAccess")}
                    </SelectItem>
                    <SelectItem value="closed">
                      {t("search.sortClosedAccess")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {visibleResults.map((paper) => {
              const screened = workspace.screenByPaper.get(paper.id);
              const inSession = sessionIds.has(paper.id);
              const screeningState = !inSession
                ? "idle"
                : screeningPendingIds.includes(paper.id)
                  ? "loading"
                  : screeningErrors[paper.id]
                    ? "error"
                    : screened?.classification_status === "completed"
                      ? "done"
                      : "idle";
              return (
                <ResultCard
                  key={paper.id}
                  paper={paper}
                  inSession={sessionIds.has(paper.id)}
                  onToggle={() => toggleCollected(paper.id)}
                  onDetails={() => onSelectPaper(paper.id)}
                  onPreviewPdf={onPreviewPdf}
                  screeningState={screeningState}
                  screeningLabel={
                    screeningState === "error"
                      ? screeningErrors[paper.id]
                      : screeningState === "done"
                        ? `${screened?.ai_classification ?? "—"} — ${screened?.reason ?? ""}`
                        : null
                  }
                  onRetry={() => retryScreening(paper.id)}
                />
              );
            })}
            {hiddenCount > 0 && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setVisibleCount((n) => n + 10)}
                >
                  {t("search.loadMore", { count: hiddenCount })}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
