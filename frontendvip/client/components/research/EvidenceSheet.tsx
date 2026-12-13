import { Check, Pencil, RotateCcw } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { FIELD_LABEL_KEYS, isExtractionField } from "@/lib/research-extraction";
import type { Paper } from "@/lib/research-papers";
import { cn } from "@/lib/utils";

import { columnLabel } from "./use-review-tools";
import { STATUS_CHIP_STYLES } from "./research-ui";
import type { EvidenceTarget, ReviewTools } from "./use-review-tools";

interface EvidenceSheetProps {
  review: ReviewTools;
  papers: Paper[];
}

export function EvidenceSheet({ review, papers }: EvidenceSheetProps) {
  const { t } = useTranslation();
  const target = review.evidenceTarget;
  const paper = target
    ? papers.find((item) => item.id === target.paperId)
    : undefined;
  const column = target
    ? review.columns.find((item) => item.id === target.columnId)
    : undefined;
  const label = column
    ? columnLabel(column, t)
    : target && isExtractionField(target.columnId)
      ? t(FIELD_LABEL_KEYS[target.columnId])
      : t("evidenceSheet.column");

  return (
    <Sheet
      open={Boolean(target && paper)}
      onOpenChange={(open) => {
        if (!open) review.openEvidence(null);
      }}
    >
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-0 sm:max-w-lg"
      >
        {target && paper && (
          <EvidenceDetail
            key={`${target.paperId}:${target.columnId}:${target.mode}`}
            review={review}
            target={target}
            paperTitle={paper.title}
            label={label}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function EvidenceDetail({
  review,
  target,
  paperTitle,
  label,
}: {
  review: ReviewTools;
  target: EvidenceTarget;
  paperTitle: string;
  label: string;
}) {
  const { t } = useTranslation();
  const view = review.getFieldView(target.paperId, target.columnId);
  const isStandardField = isExtractionField(target.columnId);
  const [isEditing, setIsEditing] = useState(target.mode === "edit");
  const [draft, setDraft] = useState(view.value ?? "");

  const handleSave = () => {
    review.saveEdit(target.paperId, target.columnId, draft);
    setIsEditing(false);
  };

  const sourceNote = () => {
    if (view.passage) return null;
    if (view.isEdited) {
      return t("evidenceSheet.manualNote");
    }
    if (!isStandardField) {
      return t("evidenceSheet.customColumnNote");
    }
    return view.value
      ? t("summaries.noSupportingPassage")
      : t("evidenceSheet.notReportedNote");
  };

  return (
    <div className="flex min-h-full flex-col">
      <SheetHeader className="border-b border-border px-6 py-5 text-left">
        <SheetDescription className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("evidenceSheet.evidenceDetail")}
        </SheetDescription>
        <SheetTitle className="text-base font-semibold text-foreground">
          {label}
        </SheetTitle>
        <p className="text-sm leading-snug text-muted-foreground">
          {paperTitle}
        </p>
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-6 px-6 py-5">
        <div className="flex flex-wrap gap-2">
          <StatusChip
            tone={view.isApproved ? "emerald" : "amber"}
            label={
              view.isApproved
                ? t("summaries.approved")
                : t("summaries.pendingApproval")
            }
          />
          <StatusChip
            tone={view.isEdited ? "indigo" : "slate"}
            label={
              view.isEdited
                ? t("summaries.edited")
                : view.extractedValue === null
                  ? t("summaries.notReported")
                  : t("summaries.extracted")
            }
          />
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("evidenceSheet.valueSection")}
          </h3>
          {isEditing ? (
            <div className="space-y-3">
              <Textarea
                id="evidence-sheet-note"
                name="evidenceNote"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label={t("evidenceSheet.editAria", { label })}
                placeholder={t("evidenceSheet.placeholder")}
                className="min-h-24"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleSave}>
                  {t("common.saveValue")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraft(view.value ?? "");
                    setIsEditing(false);
                  }}
                >
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-muted/60 p-4">
              {view.value ? (
                <p className="text-sm leading-relaxed text-foreground">
                  {view.value}
                </p>
              ) : (
                <p className="text-sm italic text-muted-foreground">
                  {t("summaries.notReported")}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("evidenceSheet.supportingEvidence")}
          </h3>
          {view.passage ? (
            <figure className="rounded-lg border-l-2 border-primary bg-card py-1 pl-4">
              <figcaption className="text-xs font-medium text-muted-foreground">
                {view.passage.section}
                {view.passage.page > 0 &&
                  `, ${t("evidenceSheet.page", { page: view.passage.page })}`}
              </figcaption>
              <blockquote className="mt-1 text-sm italic leading-relaxed text-foreground">
                “{view.passage.text}”
              </blockquote>
            </figure>
          ) : (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              {sourceNote()}
            </p>
          )}
        </section>

        {!isEditing && (
          <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-5">
            <Button
              size="sm"
              variant={view.isApproved ? "outline" : "default"}
              onClick={() =>
                review.toggleApproval(target.paperId, target.columnId)
              }
              className={cn(view.isApproved && "text-success")}
            >
              <Check className="size-4" />
              {view.isApproved
                ? t("summaries.approved")
                : t("evidenceSheet.approvedValue")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft(view.value ?? "");
                setIsEditing(true);
              }}
            >
              <Pencil className="size-4" />
              {t("evidenceSheet.editValue")}
            </Button>
            {view.isEdited && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  review.revertEdit(target.paperId, target.columnId)
                }
              >
                <RotateCcw className="size-4" />
                {t("evidenceSheet.revertToExtracted")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const CHIP_TONES = {
  emerald: STATUS_CHIP_STYLES.success,
  amber: STATUS_CHIP_STYLES.warning,
  indigo: STATUS_CHIP_STYLES.info,
  slate: STATUS_CHIP_STYLES.neutral,
} as const;

function StatusChip({
  tone,
  label,
}: {
  tone: keyof typeof CHIP_TONES;
  label: string;
}) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        CHIP_TONES[tone],
      )}
    >
      {label}
    </span>
  );
}
