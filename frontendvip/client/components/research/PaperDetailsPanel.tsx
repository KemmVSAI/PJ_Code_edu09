import {
  BookOpenText,
  Check,
  MessageSquareText,
  Plus,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { translateSourceTexts } from "@/lib/api";
import {
  scoreBarTone,
  DECISION_BADGE_STYLES,
  DECISION_LABEL_KEYS,
} from "./research-ui";
import { cn } from "@/lib/utils";

import { DecisionButtons } from "./DecisionButtons";
import type { ResearchWorkspace } from "./use-research-workspace";

interface PaperDetailsPanelProps {
  workspace: ResearchWorkspace;
  sessionId: string;
}

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function PaperDetailsPanel({
  workspace,
  sessionId,
}: PaperDetailsPanelProps) {
  const { t, language } = useTranslation();
  const [translations, setTranslations] = useState<Record<string, string[]>>(
    {},
  );
  const [translating, setTranslating] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const {
    activePaper,
    collectedPapers,
    decisions,
    setDecision,
    toggleCollected,
    askAboutPaper,
  } = workspace;

  if (!activePaper) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
          <BookOpenText className="size-5" />
        </span>
        <h3 className="mt-4 text-sm font-semibold text-foreground">
          {t("paperDetails.noPaperSelected")}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("paperDetails.noPaperHint")}
        </p>
      </div>
    );
  }

  const paper = activePaper;
  const inSession = collectedPapers.some((item) => item.id === paper.id);
  const decision = decisions[paper.id];
  const translated = language === "vi" ? translations[paper.id] : undefined;
  const sourceTexts = [
    paper.title,
    paper.keyFinding || "",
    paper.abstract || "",
    paper.limitation || "",
    paper.aiRationale || "",
    ...paper.evidence.map((item) => item.quote),
  ];

  const translatePaper = async () => {
    setTranslating(paper.id);
    setTranslationError(null);
    try {
      const result = await translateSourceTexts(sessionId, sourceTexts);
      setTranslations((current) => ({ ...current, [paper.id]: result }));
    } catch (error) {
      setTranslationError(
        error instanceof Error ? error.message : "Không thể dịch bài báo.",
      );
    } finally {
      setTranslating(null);
    }
  };

  return (
    <div className="@container min-w-0 space-y-6 p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-info/30 bg-info-soft text-info-soft-foreground"
          >
            {paper.domain}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {paper.year} · {paper.venue}
          </span>
        </div>
        <h2 className="mt-3 break-words text-base font-semibold leading-snug text-foreground">
          {translated?.[0] || paper.title}
        </h2>
        {translated && <OriginalText text={paper.title} />}
        <p className="mt-1.5 break-words text-sm text-muted-foreground">
          {paper.authors.join(", ")}
        </p>
      </div>

      {language === "vi" && (
        <div>
          <Button
            size="sm"
            variant="outline"
            disabled={translating === paper.id}
            onClick={() => void translatePaper()}
          >
            {translating === paper.id
              ? "Đang dịch..."
              : translated
                ? "Dịch lại bài báo"
                : "Dịch bài báo sang tiếng Việt"}
          </Button>
          {translationError && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {translationError}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 @min-[380px]:grid-cols-2">
        <Button
          size="sm"
          variant={inSession ? "outline" : "default"}
          className="h-auto min-h-9 min-w-0 whitespace-normal py-2 text-center leading-tight"
          onClick={() => toggleCollected(paper.id)}
        >
          {inSession ? (
            <Check className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
          {inSession
            ? t("paperDetails.inSession")
            : t("paperDetails.addToSession")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-auto min-h-9 min-w-0 whitespace-normal py-2 text-center leading-tight"
          onClick={() => askAboutPaper(paper)}
        >
          <MessageSquareText className="size-4" />
          {t("paperDetails.askAssistant")}
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/60 p-4 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">
            {t("paperDetails.citations")}
          </dt>
          <dd className="font-medium tabular-nums text-foreground">
            {paper.citations || "—"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">
            <span title={t("paperDetails.openAlexTooltip")}>
              {t("paperDetails.openAlexRelevance")}
            </span>
          </dt>
          <dd className="flex items-center gap-2 font-medium tabular-nums text-foreground">
            {paper.relevance || "—"}
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  "block h-full rounded-full",
                  scoreBarTone(paper.relevance),
                )}
                style={{ width: `${Math.min(100, paper.relevance)}%` }}
              />
            </span>
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-muted-foreground">DOI</dt>
          <dd className="break-all font-mono text-xs text-foreground">
            {paper.doi}
          </dd>
        </div>
      </dl>

      {paper.keyFinding ? (
        <DetailSection title={t("paperDetails.keyFinding")}>
          <p className="rounded-lg border border-info/30 bg-info-soft p-3 text-sm leading-relaxed text-foreground">
            {translated?.[1] || paper.keyFinding}
          </p>
          {translated && <OriginalText text={paper.keyFinding} />}
        </DetailSection>
      ) : null}

      {paper.evidence.length > 0 && (
        <DetailSection title={t("paperDetails.supportingEvidence")}>
          <ul className="space-y-3">
            {paper.evidence.map((item) => (
              <li
                key={item.quote}
                className="rounded-lg border-l-2 border-primary bg-card py-1 pl-3"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {item.section}
                </p>
                <blockquote className="mt-1 text-sm italic leading-relaxed text-foreground">
                  “
                  {translated?.[5 + paper.evidence.indexOf(item)] || item.quote}
                  ”
                </blockquote>
                {translated && <OriginalText text={item.quote} />}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      <DetailSection title={t("paperDetails.abstract")}>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {translated?.[2] || paper.abstract}
        </p>
        {translated && <OriginalText text={paper.abstract} />}
      </DetailSection>

      {paper.limitation ? (
        <DetailSection title={t("paperDetails.limitations")}>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {translated?.[3] || paper.limitation}
          </p>
          {translated && <OriginalText text={paper.limitation} />}
        </DetailSection>
      ) : null}

      <DetailSection title={t("paperDetails.aiScreening")}>
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <span className="min-w-0 break-words text-sm font-medium text-foreground">
              {t("paperDetails.aiSuggests", {
                label: t(DECISION_LABEL_KEYS[paper.aiRecommendation]),
              })}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {translated?.[4] || paper.aiRationale}
          </p>
          {translated && <OriginalText text={paper.aiRationale} />}
        </div>
      </DetailSection>

      {paper.keywords.length > 0 && (
        <DetailSection title={t("paperDetails.keywords")}>
          <div className="flex flex-wrap gap-1.5">
            {paper.keywords.map((keyword) => (
              <span
                key={keyword}
                className="rounded-md bg-muted px-2 py-1 text-xs text-foreground"
              >
                {keyword}
              </span>
            ))}
          </div>
        </DetailSection>
      )}

      {inSession && (
        <DetailSection title={t("paperDetails.yourDecision")}>
          <div className="space-y-2">
            <DecisionButtons
              paperTitle={paper.title}
              value={decision}
              onChange={(next) => setDecision(paper.id, next)}
            />
            {decision && (
              <p className="text-xs text-muted-foreground">
                {t("paperDetails.markedAs")}{" "}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px font-semibold ring-1 ring-inset",
                    DECISION_BADGE_STYLES[decision],
                  )}
                >
                  {t(DECISION_LABEL_KEYS[decision])}
                </span>
              </p>
            )}
          </div>
        </DetailSection>
      )}
    </div>
  );
}

function OriginalText({ text }: { text: string }) {
  return (
    <details className="mt-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer">Xem bản gốc</summary>
      <p className="mt-1 whitespace-pre-wrap break-words">{text}</p>
    </details>
  );
}
