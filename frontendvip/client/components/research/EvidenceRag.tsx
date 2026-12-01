import { AlertCircle, Send, Sparkles, TriangleAlert } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { getEvidenceSuggestions } from "@/lib/research-suggestions";
import type { Paper } from "@/lib/research-papers";
import { cn } from "@/lib/utils";

import { MarkdownMessage } from "./MarkdownMessage";
import type { ReviewTools } from "./use-review-tools";

import type { EvidenceAnswer } from "./use-review-tools";

interface EvidenceRagProps {
  review: ReviewTools;
  sessionTopic: string;
  selectedPapers: Paper[];
  onSelectPaper: (id: string) => void;
}

export function EvidenceRag({
  review,
  sessionTopic,
  selectedPapers,
  onSelectPaper,
}: EvidenceRagProps) {
  const { t, language } = useTranslation();
  const [question, setQuestion] = useState("");
  const [activePassageId, setActivePassageId] = useState<string | null>(null);
  const { rag, askEvidence, isLoading } = review;
  const canAsk = !isLoading && rag.status !== "loading";
  const suggestions = useMemo(
    () => getEvidenceSuggestions(sessionTopic, language),
    [sessionTopic, language],
  );

  const submit = (text: string) => {
    if (!text.trim() || !canAsk) return;
    setQuestion(text);
    askEvidence(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit(question);
    }
  };

  const focusSource = (passageId: string) => {
    setActivePassageId(passageId);
    document
      .getElementById(`source-${passageId}`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-5 overflow-y-auto px-5 py-6">
      <div className="rounded-xl border border-input bg-card shadow-sm transition-shadow focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30">
        <Textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t("evidenceRag.questionPlaceholder")}
          aria-label={t("evidenceRag.questionAria")}
          disabled={!canAsk}
          className="min-h-[56px] resize-none border-0 px-4 pt-3 shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          <span className="truncate text-xs text-muted-foreground">
            {isLoading
              ? t("evidenceRag.loadingPassages")
              : selectedPapers.length === 1
                ? t("evidenceRag.retrievesFromOne", {
                    count: selectedPapers.length,
                  })
                : t("evidenceRag.retrievesFrom", {
                    count: selectedPapers.length,
                  })}
          </span>
          <Button
            size="sm"
            disabled={!question.trim() || !canAsk}
            onClick={() => submit(question)}
          >
            <Send className="size-4" />
            {rag.status === "loading"
              ? t("evidenceRag.answering")
              : t("evidenceRag.ask")}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={!canAsk}
            onClick={() => submit(suggestion)}
            className="max-w-full break-words rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary disabled:pointer-events-none disabled:opacity-50"
          >
            {suggestion}
          </button>
        ))}
      </div>

      {selectedPapers.length === 0 && (
        <p className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
          <TriangleAlert className="size-3.5 shrink-0" />
          {t("evidenceRag.noPapersSelected")}
        </p>
      )}

      {rag.status === "idle" && (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
            <Sparkles className="size-5" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            {t("evidenceRag.idleTitle")}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            {t("evidenceRag.idleDescription")}
          </p>
        </div>
      )}

      {rag.status === "loading" && (
        <article
          aria-busy="true"
          className="rounded-xl border border-border bg-card p-5 shadow-card"
        >
          <p className="flex items-center gap-2 text-xs font-semibold text-primary">
            <Sparkles className="size-3.5" />
            {t("evidenceRag.retrieving")}
          </p>
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-11/12" />
            <Skeleton className="h-3 w-4/6" />
          </div>
        </article>
      )}

      {rag.status === "error" && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive-soft-foreground" />
            <div>
              <p className="text-sm font-semibold text-destructive-soft-foreground">
                {t("evidenceRag.errorTitle")}
              </p>
              <p className="mt-0.5 text-sm text-destructive-soft-foreground">
                {rag.message}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 bg-card"
            onClick={() => submit(rag.question)}
          >
            {t("evidenceRag.retry")}
          </Button>
        </div>
      )}

      {rag.status === "success" && (
        <AnswerView
          question={rag.question}
          result={rag.result}
          activePassageId={activePassageId}
          onCitationSelect={focusSource}
          onSelectPaper={onSelectPaper}
        />
      )}
    </div>
  );
}

function AnswerView({
  question,
  result,
  activePassageId,
  onCitationSelect,
  onSelectPaper,
}: {
  question: string;
  result: EvidenceAnswer;
  activePassageId: string | null;
  onCitationSelect: (passageId: string) => void;
  onSelectPaper: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <p className="text-xs font-medium text-muted-foreground">
        {t("evidenceRag.questionLabel")}{" "}
        <span className="text-foreground">{question}</span>
      </p>

      {!result.sufficient && (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border border-warning/40 bg-warning-soft p-4"
        >
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" />
          <div>
            <p className="text-sm font-semibold text-warning-soft-foreground">
              {t("evidenceRag.insufficientTitle")}
            </p>
            <p className="mt-0.5 text-sm text-foreground/90">
              {t("evidenceRag.insufficientDescription")}
            </p>
          </div>
        </div>
      )}

      <article className="rounded-xl border border-border bg-card p-5 shadow-card">
        <p className="mb-4 flex items-center gap-2 text-xs font-semibold text-primary">
          <Sparkles className="size-3.5" />
          {result.sufficient
            ? t("evidenceRag.aiAnswer")
            : t("evidenceRag.noSupportedAnswer")}
        </p>
        <MarkdownMessage
          content={result.content}
          citations={result.citations}
          onCitationSelect={onCitationSelect}
        />
      </article>

      {result.sources.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {result.sufficient
              ? t("evidenceRag.supportingPassages")
              : t("evidenceRag.closestPassages")}
          </h3>
          <ol className="mt-3 space-y-3">
            {result.sources.map((source, index) => {
              const isActive = activePassageId === source.passage.id;
              return (
                <li
                  key={source.passage.id}
                  id={`source-${source.passage.id}`}
                  className={cn(
                    "rounded-xl border bg-card p-4 transition-shadow",
                    isActive
                      ? "border-primary ring-2 ring-primary/20"
                      : "border-border",
                  )}
                >
                  <div className="flex gap-3">
                    {result.sufficient && (
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-info-soft text-xs font-semibold text-info-soft-foreground ring-1 ring-inset ring-info/30">
                        {index + 1}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug text-foreground">
                        {source.paper.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {source.paper.authors[0]}
                        {source.paper.authors.length > 1
                          ? ` ${t("evidenceRag.etAl")}`
                          : ""}{" "}
                        · {source.paper.year}
                      </p>
                      <p className="mt-2 text-xs font-medium text-muted-foreground">
                        {source.passage.section}
                        {source.passage.page > 0 &&
                          `, ${t("evidenceSheet.page", { page: source.passage.page })}`}
                      </p>
                      <blockquote className="mt-1 border-l-2 border-primary/60 pl-3 text-sm italic leading-relaxed text-muted-foreground">
                        “{source.passage.text}”
                      </blockquote>
                      <Button
                        variant="link"
                        size="sm"
                        className="mt-2 h-auto p-0"
                        onClick={() => onSelectPaper(source.paper.id)}
                      >
                        {t("evidenceRag.openPaperDetails")}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
