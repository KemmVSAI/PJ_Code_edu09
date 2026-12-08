// Lucian UX/UI Prompt #031 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#031
import { Check, FileText, Quote } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { translateSourceTexts } from "@/lib/api";
import {
  FIELD_LABEL_KEYS,
  SUMMARY_FIELDS,
  type ExtractionField,
} from "@/lib/research-extraction";
import type { Paper } from "@/lib/research-papers";

import type { ReviewTools } from "./use-review-tools";

interface PaperSummariesProps {
  review: ReviewTools;
  papers: Paper[];
  sessionId: string;
  onGoToSearch: () => void;
}

export function PaperSummaries({
  review,
  papers,
  sessionId,
  onGoToSearch,
}: PaperSummariesProps) {
  const summaryPaperLabelId = useId();
  const { t, language } = useTranslation();
  const [translatedFields, setTranslatedFields] = useState<
    Record<string, { source: string; values: string[] }>
  >({});
  const [translationError, setTranslationError] = useState<string | null>(null);
  const selectedPaper = review.summaryPaper;
  const selectedSummary = selectedPaper
    ? review.summaries[selectedPaper.id]
    : undefined;
  const needsTranslation =
    language === "vi" && selectedSummary?.language !== "vi";
  const sourceValues = selectedPaper
    ? SUMMARY_FIELDS.map(
        (field) => review.getFieldView(selectedPaper.id, field).value || "",
      )
    : [];
  const sourceKey = JSON.stringify(sourceValues);
  const translated = selectedPaper
    ? translatedFields[selectedPaper.id]
    : undefined;

  useEffect(() => {
    if (
      !needsTranslation ||
      !selectedPaper ||
      selectedSummary?.summary_status !== "completed" ||
      translated?.source === sourceKey
    )
      return;
    let cancelled = false;
    setTranslationError(null);
    void translateSourceTexts(sessionId, sourceValues)
      .then((values) => {
        if (!cancelled)
          setTranslatedFields((current) => ({
            ...current,
            [selectedPaper.id]: { source: sourceKey, values },
          }));
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setTranslationError(
            error instanceof Error ? error.message : "Không thể dịch tóm tắt.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [
    needsTranslation,
    selectedPaper?.id,
    sessionId,
    sourceKey,
    translated?.source,
  ]);
  if (papers.length === 0) {
    return (
      <EmptyState
        title={t("summaries.noPapers")}
        description={t("summaries.noPapersHint")}
        action={t("summaries.openSearch")}
        onAction={onGoToSearch}
      />
    );
  }

  const paper = review.summaryPaper;
  if (!paper) return null;

  const hasSummary = Boolean(review.summaries[paper.id]);
  const currentSummary = review.summaries[paper.id];
  const approvedCount = (paperId: string) =>
    SUMMARY_FIELDS.filter(
      (field) => review.getFieldView(paperId, field).isApproved,
    ).length;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="research-summary-picker min-w-0 shrink-0 border-b border-border bg-card px-4 py-4">
        <span
          id={summaryPaperLabelId}
          className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {t("summaries.sessionPapers")}
        </span>
        <Select value={paper.id} onValueChange={review.setSummaryPaperId}>
          <SelectTrigger
            aria-labelledby={summaryPaperLabelId}
            className="research-paper-trigger u031-btn min-h-16 h-auto w-full min-w-0 gap-3 px-3.5 py-3 text-left [&>span:nth-child(2)]:line-clamp-2"
          >
            <span className="research-paper-trigger-icon" aria-hidden="true">
              <FileText className="size-4" />
            </span>
            <SelectValue>{paper.title}</SelectValue>
          </SelectTrigger>
          <SelectContent className="research-select-menu max-h-80 max-w-[min(90vw,34rem)] rounded-2xl p-1">
            {papers.map((item) => (
              <SelectItem
                key={item.id}
                value={item.id}
                className="research-select-item min-h-12 whitespace-normal rounded-xl py-2.5 pr-3 leading-snug"
              >
                {item.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="mt-2.5 flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
          <span
            className="size-1.5 rounded-full bg-primary"
            aria-hidden="true"
          />
          {paper.year} ·{" "}
          {hasSummary
            ? t("summaries.approvedOf", {
                approved: approvedCount(paper.id),
                total: SUMMARY_FIELDS.length,
              })
            : t("summaries.noSummaryYet")}
        </span>
      </div>

      <div className="@container min-w-0 flex-1">
        <div className="mx-auto w-full max-w-4xl space-y-6 px-5 py-6">
          <header>
            <p className="text-xs font-medium text-muted-foreground">
              {paper.year} · {paper.venue}
            </p>
            <h2 className="mt-1 text-base font-semibold leading-snug text-foreground">
              {paper.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {paper.authors.join(", ")}
            </p>
          </header>

          {translationError && needsTranslation && (
            <p role="alert" className="text-sm text-destructive">
              {translationError}
            </p>
          )}

          {review.isLoading ? (
            <div
              className="grid gap-4 @min-[680px]:grid-cols-2"
              aria-busy="true"
            >
              {SUMMARY_FIELDS.map((field) => (
                <Skeleton key={field} className="h-36 rounded-xl" />
              ))}
            </div>
          ) : !hasSummary ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <h3 className="text-base font-semibold text-foreground">
                {t("summaries.noSummaryYet")}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                {t("summaries.noSummaryHint")}
              </p>
              {review.summaryError && (
                <p
                  role="alert"
                  className="mx-auto mt-3 max-w-md rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive-soft-foreground"
                >
                  {review.summaryError}
                </p>
              )}
              <Button
                size="sm"
                className="mt-4"
                disabled={(review.isGeneratingSummary ?? null) === paper.id}
                onClick={() => void review.generateSummary(paper.id)}
              >
                {(review.isGeneratingSummary ?? null) === paper.id
                  ? t("summaries.generating")
                  : t("summaries.generateSummary")}
              </Button>
            </div>
          ) : currentSummary &&
            (currentSummary.summary_status === "failed" ||
              currentSummary.summary_status === "timeout") ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive-soft p-8 text-center">
              <h3 className="text-base font-semibold text-destructive-soft-foreground">
                {t("summaries.failedTitle")}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-destructive-soft-foreground">
                {currentSummary.summary_error ||
                  t("summaries.failedHint", {
                    status: currentSummary.summary_status,
                  })}
              </p>
              <Button
                size="sm"
                className="mt-4"
                disabled={(review.isGeneratingSummary ?? null) === paper.id}
                onClick={() => void review.generateSummary(paper.id)}
              >
                {(review.isGeneratingSummary ?? null) === paper.id
                  ? t("summaries.generating")
                  : t("summaries.generateSummary")}
              </Button>
            </div>
          ) : needsTranslation &&
            translated?.source !== sourceKey &&
            !translationError ? (
            <div
              className="grid gap-4 @min-[680px]:grid-cols-2"
              aria-busy="true"
            >
              {SUMMARY_FIELDS.map((field) => (
                <Skeleton key={field} className="h-36 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 @min-[680px]:grid-cols-2">
              {SUMMARY_FIELDS.map((field, index) => (
                <FieldCard
                  key={field}
                  review={review}
                  paperId={paper.id}
                  field={field}
                  translatedValue={
                    needsTranslation && translated?.source === sourceKey
                      ? translated.values[index]
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FieldCard({
  review,
  paperId,
  field,
  translatedValue,
}: {
  review: ReviewTools;
  paperId: string;
  field: ExtractionField;
  translatedValue?: string;
}) {
  const { t } = useTranslation();
  const view = review.getFieldView(paperId, field);
  const label = t(FIELD_LABEL_KEYS[field]);

  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">
          {label}
        </h3>
        {view.isApproved ? (
          <span className="max-w-full rounded-full bg-success-soft px-2 py-0.5 text-center text-[11px] font-semibold text-success-soft-foreground ring-1 ring-inset ring-success/30">
            {t("summaries.approved")}
          </span>
        ) : view.isEdited ? (
          <span className="max-w-full rounded-full bg-info-soft px-2 py-0.5 text-center text-[11px] font-semibold text-info-soft-foreground ring-1 ring-inset ring-info/30">
            {t("summaries.edited")}
          </span>
        ) : null}
      </div>

      {view.value ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-foreground">
            {translatedValue || view.value}
          </p>
          {translatedValue && translatedValue !== view.value && (
            <details className="mt-1 text-xs text-muted-foreground">
              <summary className="cursor-pointer">Xem bản gốc</summary>
              <p className="mt-1 break-words">{view.value}</p>
            </details>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm italic text-muted-foreground">
          {t("summaries.notReported")}
        </p>
      )}

      <div className="mt-auto space-y-3 pt-4">
        {view.passage ? (
          <button
            type="button"
            onClick={() =>
              review.openEvidence({ paperId, columnId: field, mode: "view" })
            }
            className="flex max-w-full items-start gap-1.5 break-words text-left text-xs font-medium text-primary hover:underline"
          >
            <Quote className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              {view.passage.section}
              {view.passage.page > 0 &&
                `, ${t("evidenceSheet.pageShort", { page: view.passage.page })}`}
            </span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <FileText className="size-3.5" />
            {t("summaries.noSupportingPassage")}
          </span>
        )}
        <div className="flex min-w-0 flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-auto min-h-9 min-w-0 flex-1 basis-28 whitespace-normal py-2 text-center leading-tight"
            onClick={() =>
              review.openEvidence({ paperId, columnId: field, mode: "edit" })
            }
          >
            {t("common.edit")}
          </Button>
          <Button
            variant={view.isApproved ? "outline" : "default"}
            size="sm"
            className="h-auto min-h-9 min-w-0 flex-1 basis-28 whitespace-normal py-2 text-center leading-tight"
            onClick={() => review.toggleApproval(paperId, field)}
          >
            <Check className="size-3.5" />
            {view.isApproved
              ? t("summaries.approved")
              : t("summaries.pendingApproval")}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function EmptyState({
  title,
  description,
  action,
  onAction,
}: {
  title: string;
  description: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="max-w-sm rounded-xl border border-dashed border-border bg-card p-8 text-center">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <Button variant="outline" size="sm" className="mt-4" onClick={onAction}>
          {action}
        </Button>
      </div>
    </div>
  );
}
