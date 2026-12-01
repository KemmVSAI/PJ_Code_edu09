import type { PaperDecision } from "@/lib/research-papers";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

import { DECISION_BUTTON_STYLES, DECISION_LABEL_KEYS } from "./research-ui";

const DECISIONS: PaperDecision[] = ["include", "exclude", "maybe"];

interface DecisionButtonsProps {
  paperTitle: string;
  value?: PaperDecision;
  onChange: (decision: PaperDecision) => void;
  className?: string;
}

export function DecisionButtons({
  paperTitle,
  value,
  onChange,
  className,
}: DecisionButtonsProps) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("decisions.groupLabel", { title: paperTitle })}
      className={cn("flex min-w-0 flex-wrap gap-2", className)}
    >
      {DECISIONS.map((decision) => (
        <button
          key={decision}
          type="button"
          aria-pressed={value === decision}
          onClick={() => onChange(decision)}
          className={cn(
            "min-h-8 min-w-[5.5rem] flex-1 rounded-lg border border-input bg-card px-2 py-1 text-xs font-semibold leading-tight text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            DECISION_BUTTON_STYLES[decision],
          )}
        >
          {t(DECISION_LABEL_KEYS[decision])}
        </button>
      ))}
    </div>
  );
}
