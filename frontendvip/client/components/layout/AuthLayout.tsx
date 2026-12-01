import { Effect, Effects } from "@animate-ui/react/primitives/effects/effect";
import { toCssTiming, transition } from "@animate-ui/react/utils/motion";
import {
  ArrowUpRight,
  FileDown,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";

import { useTranslation } from "@/i18n";

import { Logo } from "./Logo";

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
const SWAP_TIMING = toCssTiming(transition.panelHeight);

export function AuthLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isRegister = pathname === "/register";
  const panelMotion = {
    transitionDuration: `${SWAP_TIMING.duration}ms`,
    transitionTimingFunction: SWAP_TIMING.easing,
  };

  return (
    <div className="relative h-dvh overflow-hidden bg-background">
      <aside
        style={panelMotion}
        className={`absolute inset-y-0 left-0 hidden w-1/2 overflow-hidden bg-[#101b3b] px-10 py-8 text-white transition-transform motion-reduce:transition-none lg:flex lg:flex-col xl:px-16 ${isRegister ? "lg:translate-x-full" : "lg:translate-x-0"}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage: "linear-gradient(135deg, transparent 10%, black 95%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-48 -top-48 size-[38rem] rounded-full border border-white/10 bg-indigo-500/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[-18rem] top-[-7rem] size-[42rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-64 -left-40 size-[36rem] rounded-full bg-indigo-500/15"
        />

        <div className="relative flex items-center justify-between gap-6">
          <Logo className="text-white" />
          <span className="flex items-center gap-2 border-b border-white/25 pb-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/65">
            {t("authLayout.kicker")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </span>
        </div>

        <div className="relative my-auto max-w-[42rem] py-6">
          <div className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.28em] text-indigo-200">
            <span className="h-px w-10 bg-indigo-300" />
            {t("authLayout.processLabel")}
          </div>
          <h2 className="max-w-[14ch] font-sans text-[clamp(2.75rem,4.3vw,4.6rem)] font-bold leading-[1.04] tracking-[-0.055em] text-white [@media(max-height:780px)]:text-4xl">
            {t("authLayout.heroTitle")}
          </h2>
          <Effect asChild fade slide={{ offset: 14 }} blur={{ initialBlur: 2 }}>
            <p className="mt-5 max-w-[34rem] text-base leading-6 text-slate-200/80 xl:text-lg [@media(max-height:780px)]:line-clamp-2">
              {t("authLayout.heroSubtitle")}
            </p>
          </Effect>

          <div className="relative mt-7 max-w-[34rem] border-l border-white/20 pl-5 xl:mt-9 [@media(max-height:780px)]:mt-4">
            <Effects
              asChild
              fade
              slide={{ offset: 16 }}
              blur={{ initialBlur: 3 }}
              holdDelay={75}
            >
              {FEATURES.map(
                ({ icon: Icon, titleKey, descriptionKey }, index) => (
                  <div
                    key={titleKey}
                    className="group relative mb-3 flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-3.5 backdrop-blur-sm transition-colors hover:bg-white/[0.1] last:mb-0 [@media(max-height:780px)]:py-2.5"
                  >
                    <span className="absolute -left-[1.44rem] top-6 size-2 rounded-full border border-indigo-200 bg-[#101b3b]" />
                    <span className="pt-1 font-mono text-xs text-indigo-200/75">
                      0{index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white xl:text-base">
                        {t(titleKey)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-200/65 xl:text-sm [@media(max-height:780px)]:hidden">
                        {t(descriptionKey)}
                      </p>
                    </div>
                    <Icon
                      className="mt-0.5 size-4 shrink-0 text-indigo-200/80"
                      aria-hidden="true"
                    />
                  </div>
                ),
              )}
            </Effects>
          </div>
        </div>

        <div className="relative flex items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-white/50">
          <span>
            {t("authLayout.copyright", { year: new Date().getFullYear() })}
          </span>
          <span className="font-mono tracking-[0.16em]">LRA / 001</span>
        </div>
      </aside>

      <main
        style={panelMotion}
        className={`relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-background px-5 py-5 transition-transform motion-reduce:transition-none sm:px-10 lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2 lg:px-10 xl:px-14 ${isRegister ? "lg:-translate-x-full" : "lg:translate-x-0"}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full border border-primary/10 bg-primary/[0.035]"
        />
        <div className="relative lg:hidden">
          <Logo className="text-foreground" />
        </div>
        <div className="relative flex flex-1 items-center justify-center py-5 lg:py-8">
          <div className="w-full max-w-[29rem]">
            <div key={pathname} className="auth-form-enter">
              <Outlet />
            </div>
          </div>
        </div>
        <div
          className="relative h-px bg-border/70 lg:hidden"
          aria-hidden="true"
        />
      </main>
    </div>
  );
}
