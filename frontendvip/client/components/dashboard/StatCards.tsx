import type { LucideIcon } from "lucide-react";
import { Effects } from "@animate-ui/react/primitives/effects/effect";
import { CountingNumber } from "@animate-ui/react/primitives/texts/counting-number";
import { useTranslation } from "@/i18n";

export interface StatItem {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
}

export function StatCards({ stats }: { stats: StatItem[] }) {
  const { language } = useTranslation();
  const separator = language === "vi" ? "." : ",";

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Effects
        asChild
        fade
        slide={{ offset: 16 }}
        blur={{ initialBlur: 4 }}
        holdDelay={90}
        inView
      >
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-border bg-card p-5 shadow-card"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">
                {label}
              </p>
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-[18px]" />
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
              <CountingNumber
                number={value}
                thousandSeparator={separator}
                inView
              />
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          </div>
        ))}
      </Effects>
    </div>
  );
}
