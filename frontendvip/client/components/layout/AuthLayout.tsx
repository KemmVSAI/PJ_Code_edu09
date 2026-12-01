import { FileDown, Search, Sparkles, type LucideIcon } from "lucide-react";
import { Outlet } from "react-router-dom";
import { Effect, Effects } from "@animate-ui/react/primitives/effects/effect";

import { Logo } from "./Logo";
import { useTranslation } from "@/i18n";

const FEATURES: {
  icon: LucideIcon;
  titleKey: string;
  descriptionKey: string;
}[] = [
  {
    icon: Search,
    titleKey: "authLayout.feature1Title",
    descriptionKey: "authLayout.feature1Description",
  },
  {
    icon: Sparkles,
    titleKey: "authLayout.feature2Title",
    descriptionKey: "authLayout.feature2Description",
  },
  {
    icon: FileDown,
    titleKey: "authLayout.feature3Title",
    descriptionKey: "authLayout.feature3Description",
  },
];

export function AuthLayout() {
  const { t } = useTranslation();

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-navy px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-primary/30 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-primary/20 blur-3xl"
        />

        <Logo className="relative text-white" />

        <div className="relative max-w-lg">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            {t("authLayout.heroTitle")}
          </h2>
          <Effect asChild fade slide={{ offset: 16 }} blur={{ initialBlur: 2 }}>
            <p className="mt-5 text-base leading-relaxed text-white/70">
              {t("authLayout.heroSubtitle")}
            </p>
          </Effect>

          <ul className="mt-10 space-y-6">
            <Effects
              asChild
              fade
              slide={{ offset: 20 }}
              blur={{ initialBlur: 4 }}
              holdDelay={110}
            >
              {FEATURES.map(({ icon: Icon, titleKey, descriptionKey }) => (
                <li key={titleKey} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-inset ring-white/15">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <p className="font-medium">{t(titleKey)}</p>
                    <p className="mt-1 text-sm leading-relaxed text-white/65">
                      {t(descriptionKey)}
                    </p>
                  </div>
                </li>
              ))}
            </Effects>
          </ul>
        </div>

        <p className="relative text-sm text-white/50">
          {t("authLayout.copyright", { year: new Date().getFullYear() })}
        </p>
      </aside>

      <main className="flex flex-col bg-background px-6 py-10 sm:px-10">
        <div className="lg:hidden">
          <Logo className="text-foreground" />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
