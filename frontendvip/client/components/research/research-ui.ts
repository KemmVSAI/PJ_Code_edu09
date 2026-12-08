import type { PaperDecision } from "@/lib/research-papers";

export const DECISION_LABEL_KEYS: Record<PaperDecision, string> = {
  include: "decisions.include",
  exclude: "decisions.exclude",
  maybe: "decisions.maybe",
};

export const DECISION_BUTTON_STYLES: Record<PaperDecision, string> = {
  include:
    "border-success bg-success !text-white dark:bg-[hsl(152_65%_32%)] hover:brightness-95",
  exclude:
    "border-destructive bg-destructive !text-white hover:brightness-95",
  maybe:
    "border-warning bg-warning !text-white dark:bg-[hsl(27_88%_37%)] hover:brightness-95",
};

/** Badge/chip trạng thái dùng chung (status semantic tokens — WCAG AA):
 *  bg soft + text đậm, ring cùng tông. Cả light/dark đều đọc rõ. */
export const STATUS_CHIP_STYLES = {
  success:
    "bg-success-soft text-success-soft-foreground ring-success/30",
  warning:
    "bg-warning-soft text-warning-soft-foreground ring-warning/30",
  danger:
    "bg-destructive-soft text-destructive-soft-foreground ring-destructive/30",
  info: "bg-info-soft text-info-soft-foreground ring-info/30",
  neutral: "bg-muted text-foreground ring-border",
} as const;

export const DECISION_BADGE_STYLES: Record<PaperDecision, string> = {
  include: STATUS_CHIP_STYLES.success,
  exclude: STATUS_CHIP_STYLES.danger,
  maybe: STATUS_CHIP_STYLES.warning,
};

export const scoreBarTone = (score: number) => {
  if (score >= 85) return "bg-success";
  if (score >= 65) return "bg-primary";
  return "bg-muted-foreground/50";
};
