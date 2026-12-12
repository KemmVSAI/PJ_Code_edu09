import { toCssTiming, transition } from "@animate-ui/react/utils/motion";
import { Outlet, useLocation } from "react-router-dom";

import { useTranslation } from "@/i18n";
import { GradientBackground } from "@/components/GradientBackground";
import { Constellation } from "@/components/Constellation";

import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import "./auth-background.css";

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
    <div className="lucian-auth-surface relative h-dvh overflow-hidden bg-background">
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

        <Constellation className="sky" />
        <div className="relative">
          <Logo className="text-white" />
        </div>

        <div className="relative my-auto max-w-[34rem] py-6">
          <h2 className="max-w-[14ch] font-sans text-[clamp(2.75rem,4.3vw,4.6rem)] font-bold leading-[1.04] tracking-[-0.055em] text-white [@media(max-height:780px)]:text-4xl">
            {t("authLayout.heroTitle")}
          </h2>
          <p className="mt-5 max-w-[28rem] text-base leading-7 text-slate-200 xl:text-lg">
            {t("authLayout.heroSubtitle")}
          </p>
        </div>

        <div className="relative border-t border-white/25 pt-6 text-xs text-white/80">
          <span>
            {t("authLayout.copyright", { year: new Date().getFullYear() })}
          </span>
        </div>
      </aside>

      <main
        style={panelMotion}
        className={`relative isolate flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-background px-5 py-5 transition-transform motion-reduce:transition-none sm:px-10 lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2 lg:px-10 xl:px-14 [@media(max-height:780px)]:py-3 ${isRegister ? "lg:-translate-x-full" : "lg:translate-x-0"}`}
      >
        <GradientBackground className="auth-gradient" />
        <Constellation className="compact lg:hidden" />
        <div className="auth-floating-dots" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => (
            <span key={index} />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 z-0 size-[34rem] rounded-full border border-primary/10 bg-primary/[0.035]"
        />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <Logo className="text-foreground" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>
        <div className="relative z-10 flex flex-1 items-center justify-center py-5 lg:py-8 [@media(max-height:780px)]:py-2">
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
