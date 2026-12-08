import { Hammer } from "lucide-react";

import { useTranslation } from "@/i18n";

export function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="ux flex min-h-[60vh] items-center justify-center">
      <div className="lucian-auth-card relative w-full max-w-md overflow-hidden rounded-[1.75rem] border border-border bg-card p-10 text-center">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-indigo-400 to-transparent"
        />
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent text-primary ring-8 ring-accent/50">
          <Hammer className="size-5" />
        </span>
        <h2 className="mt-5 text-lg font-semibold text-foreground">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {description ?? t("placeholder.description")}
        </p>
      </div>
    </div>
  );
}
