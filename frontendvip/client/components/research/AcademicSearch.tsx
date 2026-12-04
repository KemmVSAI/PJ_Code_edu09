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
  suggestState,
  suggestLabel,
  onSuggest,
}: {
  paper: Paper;
  inSession: boolean;
  onToggle: () => void;
  onDetails: () => void;
  onPreviewPdf: (paper: Paper) => void;
  /** Trạng thái "⚡ Đề xuất AI" cho card này (feedback 02/12): idle | loading | done | error */
  suggestState?: "idle" | "loading" | "done" | "error";
  suggestLabel?: string | null;
  onSuggest?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-elevated">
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

      {/* "⚡ Đề xuất AI" (feedback 02/12): screen-on-demand ngay card — user
          không phải biết tab Screening. Nhãn = ĐỀ XUẤT, quyết định vẫn là
          nút Chọn/Loại (HITL). */}
      {onSuggest && suggestState !== "done" && (
        <div className="mt-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={suggestState === "loading"}
            onClick={onSuggest}
          >
            {suggestState === "loading" ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {suggestState === "loading"
              ? t("search.suggestLoading")
              : t("search.suggestButton")}
          </Button>
          {suggestState === "error" && (
            <p role="alert" className="mt-1 text-xs text-destructive">
              {t("search.suggestError")}
            </p>
          )}
        </div>
      )}
      {suggestState === "done" && suggestLabel && (
        <p className="mt-2 flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            <span className="font-semibold">{t("search.suggestLabel")} </span>
            {suggestLabel}
            {!inSession && (
              <span className="mt-1 block text-muted-foreground">
                {t("search.suggestAutoAdded")}
              </span>
            )}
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
    suggestScreening,
    screenByPaper,
  } = workspace;
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // Số kết quả (feedback 01/12: trước đây FE hardcode 10 — BE schema cho 1–50,
  // PRD scope 50 paper/session; quà free-tier OpenRouter ~50 req/ngày nên cap 50)
  const [maxResults, setMaxResults] = useState(10);
  const [resultSort, setResultSort] = useState<
    "relevance" | "ranking" | "recent" | "open" | "closed"
  >("relevance");
  const isLoading = search.status === "loading";
  const activeFilters = countActiveFilters(searchForm);

  const updateForm = (patch: Partial<SearchForm>) =>
    setSearchForm({ ...searchForm, ...patch });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    runSearch(searchForm, maxResults);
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
  }, [search.results, resultSort]);

  useEffect(() => {
    if (search.dateSortApplied) setResultSort("recent");
  }, [search.dateSortApplied, search.results]);

  // "Load more" (feedback 01/12): 50 kết quả render hết 1 cột rất dài — hiển
  // thị theo lô 10, nút Load more tăng dần. Reset về 10 khi kết quả đổi
  // (search mới / sort đổi không reset — sort trong 50 cái đã có).
  const [visibleCount, setVisibleCount] = useState(10);
  // "⚡ Đề xuất AI" per-card state (feedback 02/12)
  const [suggestStates, setSuggestStates] = useState<
    Record<string, "idle" | "loading" | "done" | "error">
  >({});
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
        className="shrink-0 space-y-3 border-b border-border bg-card p-5"
      >
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchForm.query}
              onChange={(event) => updateForm({ query: event.target.value })}
              placeholder={t("search.searchPlaceholder")}
              aria-label={t("search.searchAria")}
              className="h-10 pl-9"
            />
          </div>
          <Button
            type="submit"
            disabled={isLoading || !searchForm.query.trim()}
            className="h-10 px-5"
          >
            {isLoading ? t("search.searching") : t("search.search")}
          </Button>
          <Select
            value={String(maxResults)}
            onValueChange={(value) => setMaxResults(Number(value))}
          >
            <SelectTrigger
              className="h-10 w-[130px]"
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

        <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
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
                <SelectTrigger id="filter-year-to" className="h-9">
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

      {/* Vai trò tab (FB-04): phân biệt Search (tìm + đánh giá sơ bộ) với
          Screening (quyết định Include/Exclude toàn tập) — 1 dòng ngắn. */}
      <p className="shrink-0 border-b border-border bg-muted/40 px-5 py-1.5 text-xs text-muted-foreground">
        {t("search.roleNote")}
      </p>

      <div className="min-h-0 flex-1 overflow-y-auto bg-background/60 p-5">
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
              onClick={() =>
                search.ranForm && runSearch(search.ranForm, maxResults)
              }
            >
              {t("search.retrySearch")}
            </Button>
          </div>
        )}

        {search.status === "success" &&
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
          <div className="mx-auto max-w-2xl rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <h3 className="text-base font-semibold text-foreground">
              {t("search.noResultsTitle")}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {t("search.noResultsDescription")}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-5"
              onClick={resetFilters}
            >
              {t("search.resetFilters")}
            </Button>
          </div>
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
                      {t("search.sortRelevance")}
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
              const suggestState =
                suggestStates[paper.id] ??
                (screened?.classification_status === "completed"
                  ? "done"
                  : "idle");
              return (
                <ResultCard
                  key={paper.id}
                  paper={paper}
                  inSession={sessionIds.has(paper.id)}
                  onToggle={() => toggleCollected(paper.id)}
                  onDetails={() => onSelectPaper(paper.id)}
                  onPreviewPdf={onPreviewPdf}
                  suggestState={suggestState}
                  suggestLabel={
                    screened?.classification_status === "completed"
                      ? `${screened.ai_classification ?? "—"} — ${screened.reason}`
                      : null
                  }
                  onSuggest={() => {
                    setSuggestStates((prev) => ({
                      ...prev,
                      [paper.id]: "loading",
                    }));
                    void suggestScreening(paper.id).then((res) => {
                      setSuggestStates((prev) => ({
                        ...prev,
                        [paper.id]: res.ok ? "done" : "error",
                      }));
                    });
                  }}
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
