// Lucian UX/UI Prompt #426 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#426
import type { LucideIcon } from "lucide-react";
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
    <div className="ux u426">
      <ul className="u426-cd">
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <li key={label} className="u426-c">
            <span className="u426-n">
              <CountingNumber
                number={value}
                thousandSeparator={separator}
                inView
              />
            </span>
            <span className="u426-label">
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </span>
            <small className="u426-hint">{hint}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
