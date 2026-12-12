// Lucian UX/UI Prompt #197 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#197
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "@/i18n";
import { tourTargets, type TourStep } from "@/lib/onboarding";
import { Button } from "./ui/button";
import "./guided-tour.css";

interface TourProps {
  step: TourStep;
  onChange: (step: TourStep | null) => void;
  onCreate?: () => Promise<boolean>;
}

export function GuidedTour({ step, onChange, onCreate }: TourProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const previous = step === 1 ? 0 : step === 3 ? 2 : null;
  const name = ["dashboard", "session", "workflow", "search"][step];

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>(tourTargets[step]);
    const highlight = ring.current!;
    const card = tip.current!;
    const root = dialog.current!;
    next.current?.focus({ preventScroll: true });
    target?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });

    function position() {
      const width = root.clientWidth;
      const height = root.clientHeight;
      const rect = target?.getBoundingClientRect();
      const cardWidth = card.offsetWidth;
      const cardHeight = card.offsetHeight;
      const clamp = (x: number, low: number, high: number) =>
        Math.max(low, Math.min(x, high));
      const center = rect ? rect.left + rect.width / 2 : width / 2;
      const left = clamp(center - cardWidth / 2, 12, width - cardWidth - 12);
      const below = rect && height - rect.bottom >= cardHeight + 32;
      const above = rect && rect.top >= cardHeight + 32;
      const anchored = rect && rect.width && rect.height && (below || above);
      const top = anchored
        ? below
          ? rect.bottom + 19
          : rect.top - cardHeight - 19
        : (height - cardHeight) / 2;
      root.classList.toggle("is-centered", !anchored);
      if (anchored) {
        const x = Math.max(6, rect.left - 6);
        Object.assign(highlight.style, {
          left: x + "px",
          top: rect.top - 6 + "px",
          width: Math.min(width - x - 6, rect.right + 6 - x) + "px",
          height: rect.height + 12 + "px",
        });
      }
      card.classList.toggle("above", !!anchored && !below);
      card.style.left = left + "px";
      card.style.top = top + "px";
      card.style.setProperty(
        "--ax",
        clamp(center - left, 20, cardWidth - 20) + "px",
      );
    }
    position();
    const observer = new ResizeObserver(position);
    if (target) observer.observe(target);
    observer.observe(card);
    observer.observe(root);
    window.addEventListener("scroll", position, true);
    // The dashboard and tabs may still be entering when the route mounts.
    const animations = target?.getAnimations({ subtree: false }) ?? [];
    for (const animation of animations)
      animation.addEventListener("finish", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
      for (const animation of animations)
        animation.removeEventListener("finish", position);
    };
  }, [step]);

  function finish() {
    if (busy) return;
    dialog.current?.close();
    onChange(null);
    const selector = step >= 2 ? tourTargets[3] : tourTargets[1];
    document.querySelector<HTMLElement>(selector)?.focus();
  }

  function back() {
    if (busy || previous === null) return;
    setFailed(false);
    onChange(previous);
  }

  async function advance() {
    if (busy) return;
    if (step === 0) return onChange(1);
    if (step === 2) return onChange(3);
    if (step === 3) return finish();
    setFailed(false);
    setBusy(true);
    if (!(await onCreate?.())) {
      setBusy(false);
      setFailed(true);
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      className="ux u197"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      onKeyDown={(event) => {
        if (busy || event.repeat) return;
        if (event.key === "ArrowLeft") back();
        if (event.key === "ArrowRight" && step !== 1) void advance();
      }}
    >
      <div ref={ring} className="u197-ring" aria-hidden="true" />
      <div ref={tip} className="u197-tip">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-primary">
              {t("tour.step", { current: step + 1, total: tourTargets.length })}
            </span>
            <span aria-hidden="true" className="u197-dots">
              {tourTargets.map((id, i) => (
                <i key={id} className={step === i ? "on" : ""} />
              ))}
            </span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            disabled={busy}
            onClick={finish}
          >
            {t("tour.skip")}
          </Button>
        </div>
        <div key={name} aria-live="polite">
          <h2 id="tour-title" className="mt-2 text-lg font-bold leading-tight">
            {t("tour." + name + "Title")}
          </h2>
          <p
            id="tour-body"
            className="mt-2 text-sm leading-relaxed text-muted-foreground"
          >
            {t("tour." + name + "Body")}
          </p>
        </div>
        {failed && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {t("dashboard.failedCreate")}
          </p>
        )}
        <div className="mt-5 flex items-center justify-between gap-2">
          {previous !== null && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={back}>
              <ArrowLeft className="size-4" />
              {t("tour.back")}
            </Button>
          )}
          <Button
            ref={next}
            className="ml-auto min-h-10 rounded-xl"
            disabled={busy}
            onClick={() => void advance()}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                {t("tour.creating")}
              </>
            ) : (
              <>
                {failed
                  ? t("common.retry")
                  : step === 1
                    ? t("tour.create")
                    : step === 3
                      ? t("tour.finish")
                      : t("tour.next")}
                {step === 3 ? (
                  <Check className="size-4" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
              </>
            )}
          </Button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
