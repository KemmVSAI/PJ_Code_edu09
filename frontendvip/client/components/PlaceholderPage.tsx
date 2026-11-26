import { Hammer } from "lucide-react";

import { useTranslation } from "@/i18n";

export function PlaceholderPage({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md rounded-xl border border-dashed border-border bg-card p-10 text-center shadow-card">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
          <Hammer className="size-5" />
        </span>
        <h2 className="mt-5 text-lg font-semibold text-foreground">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("placeholder.description")}
        </p>
      </div>
    </div>
  );
}
