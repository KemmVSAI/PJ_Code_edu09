import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RESEARCH_DOMAINS, RESEARCH_OBJECTIVES } from "@/lib/research-data";

const OBJECTIVE_LABEL_KEYS: Record<(typeof RESEARCH_OBJECTIVES)[number], string> = {
  "Systematic review": "objectives.systematicReview",
  "Scoping review": "objectives.scopingReview",
  "Narrative review": "objectives.narrativeReview",
  "Meta-analysis": "objectives.metaAnalysis",
};

const DOMAIN_LABEL_KEYS: Record<(typeof RESEARCH_DOMAINS)[number], string> = {
  "Medicine & Health": "domains.medicineHealth",
  "Computer Science": "domains.computerScience",
  "Environmental Science": "domains.environmentalScience",
  Psychology: "domains.psychology",
  Economics: "domains.economics",
  Engineering: "domains.engineering",
};

export function makeNewSessionSchema(t: (key: string) => string) {
  return z
    .object({
      topic: z.string().trim().min(3, t("newSessionDialog.topicError")),
      researchQuestion: z
        .string()
        .trim()
        .min(10, t("newSessionDialog.questionError")),
      objective: z.string().min(1, t("newSessionDialog.objectiveError")),
      domain: z.string().min(1, t("newSessionDialog.domainError")),
      keywords: z.string().trim().min(2, t("newSessionDialog.keywordsError")),
      yearFrom: z.string().min(1, t("newSessionDialog.yearError")),
      yearTo: z.string().min(1, t("newSessionDialog.yearError")),
    })
    .refine((values) => Number(values.yearFrom) <= Number(values.yearTo), {
      path: ["yearTo"],
      message: t("newSessionDialog.yearError"),
    });
}

export type NewResearchSessionValues = z.infer<
  ReturnType<typeof makeNewSessionSchema>
>;

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 40 }, (_, index) =>
  String(CURRENT_YEAR - index),
);

interface NewResearchSessionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (values: NewResearchSessionValues) => void;
}

export function NewResearchSessionDialog({
  open,
  onOpenChange,
  onCreate,
}: NewResearchSessionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto p-0">
        <NewResearchSessionForm
          onCancel={() => onOpenChange(false)}
          onSubmitValues={(values) => {
            onCreate(values);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function NewResearchSessionForm({
  onCancel,
  onSubmitValues,
}: {
  onCancel: () => void;
  onSubmitValues: (values: NewResearchSessionValues) => void;
}) {
  const { t } = useTranslation();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<NewResearchSessionValues>({
    resolver: zodResolver(makeNewSessionSchema(t)),
    defaultValues: {
      topic: "",
      researchQuestion: "",
      objective: "",
      domain: "",
      keywords: "",
      yearFrom: "2018",
      yearTo: String(CURRENT_YEAR),
    },
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmitValues)}>
      <DialogHeader className="border-b border-border px-6 py-5 text-left">
        <DialogTitle className="text-xl">
          {t("newSessionDialog.title")}
        </DialogTitle>
        <DialogDescription>
          {t("newSessionDialog.description")}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-5 px-6 py-6 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="session-topic">{t("newSessionDialog.topic")}</Label>
          <Input
            id="session-topic"
            placeholder={t("newSessionDialog.topicPlaceholder")}
            aria-invalid={!!errors.topic}
            {...register("topic")}
          />
          {errors.topic && (
            <p className="text-sm text-destructive">{errors.topic.message}</p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="session-question">
            {t("newSessionDialog.researchQuestion")}
          </Label>
          <Textarea
            id="session-question"
            rows={3}
            placeholder={t("newSessionDialog.questionPlaceholder")}
            aria-invalid={!!errors.researchQuestion}
            {...register("researchQuestion")}
          />
          {errors.researchQuestion && (
            <p className="text-sm text-destructive">
              {errors.researchQuestion.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="session-objective">
            {t("newSessionDialog.objective")}
          </Label>
          <Controller
            name="objective"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="session-objective"
                  aria-invalid={!!errors.objective}
                >
                  <SelectValue
                    placeholder={t("newSessionDialog.objectivePlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {RESEARCH_OBJECTIVES.map((objective) => (
                    <SelectItem key={objective} value={objective}>
                      {t(OBJECTIVE_LABEL_KEYS[objective])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.objective && (
            <p className="text-sm text-destructive">
              {errors.objective.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="session-domain">
            {t("newSessionDialog.domain")}
          </Label>
          <Controller
            name="domain"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="session-domain"
                  aria-invalid={!!errors.domain}
                >
                  <SelectValue
                    placeholder={t("newSessionDialog.domainPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {RESEARCH_DOMAINS.map((domain) => (
                    <SelectItem key={domain} value={domain}>
                      {t(DOMAIN_LABEL_KEYS[domain])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.domain && (
            <p className="text-sm text-destructive">{errors.domain.message}</p>
          )}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="session-keywords">
            {t("newSessionDialog.keywords")}
          </Label>
          <Input
            id="session-keywords"
            placeholder={t("newSessionDialog.keywordsPlaceholder")}
            aria-invalid={!!errors.keywords}
            {...register("keywords")}
          />
          {errors.keywords ? (
            <p className="text-sm text-destructive">
              {errors.keywords.message}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("newSessionDialog.keywordsHelper")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="session-year-from">
            {t("newSessionDialog.startYear")}
          </Label>
          <Controller
            name="yearFrom"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="session-year-from">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {YEAR_OPTIONS.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.yearFrom && (
            <p className="text-sm text-destructive">
              {errors.yearFrom.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="session-year-to">
            {t("newSessionDialog.endYear")}
          </Label>
          <Controller
            name="yearTo"
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="session-year-to"
                  aria-invalid={!!errors.yearTo}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {YEAR_OPTIONS.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.yearTo && (
            <p className="text-sm text-destructive">{errors.yearTo.message}</p>
          )}
        </div>
      </div>

      <DialogFooter className="gap-2 border-t border-border bg-muted/60 px-6 py-4 sm:space-x-0">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("newSessionDialog.createSession")}</Button>
      </DialogFooter>
    </form>
  );
}
