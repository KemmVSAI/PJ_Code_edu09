// Lucian UX/UI Prompt #089 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#089
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "@/i18n";
import "./lucian-not-found.css";

const destinations = [
  { path: "/", label: "Dashboard" },
  { path: "/research-chat", label: "Research" },
  { path: "/review-export", label: "Review & Export" },
];

export function LucianNotFound() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const compass = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [target, setTarget] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function pointCompass(event: PointerEvent<HTMLDivElement>) {
    if (!compass.current || target) return;
    const box = compass.current.getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    compass.current.style.setProperty(
      "--needle-angle",
      `${(Math.atan2(dx, -dy) * 180) / Math.PI}deg`,
    );
  }

  function go(path: string) {
    if (target) return;
    setTarget(path);
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 700;
    timer.current = setTimeout(() => navigate(path), delay);
  }

  return (
    <div className="not-found-backdrop">
      <div
        className={`ux u089${target ? " found" : ""}`}
        onPointerMove={pointCompass}
        onPointerLeave={() =>
          compass.current?.style.setProperty("--needle-angle", "0deg")
        }
      >
        <div className="u089-url">
          <svg viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="7" cy="7" r="5.6" />
            <path d="M1.6 7h10.8M7 1.4c1.8 1.6 1.8 9.6 0 11.2M7 1.4c-1.8 1.6-1.8 9.6 0 11.2" />
          </svg>
          <span>
            LitReview <b>{target ?? location.pathname}</b>
          </span>
        </div>
        <div
          className="u089-num"
          role="img"
          aria-label={target ? "200 OK" : "404 error"}
        >
          <span className="u089-d" aria-hidden="true">
            <span
              className="u089-col"
              style={{ "--v": target ? 2 : 4 } as CSSProperties}
            >
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
            </span>
          </span>
          <span ref={compass} className="u089-cp" aria-hidden="true">
            <svg viewBox="0 0 72 72">
              <circle className="u089-ring" cx="36" cy="36" r="30.5" />
              <path className="u089-tk" d="M36 14v3M36 55v3M14 36h3M55 36h3" />
              <g className="u089-nd">
                <path d="M36 15.5l5.5 20.5h-11z" fill="#E5484D" />
                <path d="M36 56.5l-5.5-20.5h11z" fill="var(--ux-ink-3)" />
              </g>
              <circle className="u089-hub" cx="36" cy="36" r="3.4" />
            </svg>
          </span>
          <span className="u089-d" aria-hidden="true">
            <span
              className="u089-col"
              style={{ "--v": target ? 0 : 4 } as CSSProperties}
            >
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
            </span>
          </span>
        </div>
        <h1 className="u089-t" aria-live="polite">
          {target ? t("notFound.found") : t("notFound.title")}
        </h1>
        <p className="u089-s">{target ? target : t("notFound.description")}</p>
        <div className="u089-lab">
          <span>{t("notFound.shortcuts")}</span>
        </div>
        <ul className="u089-sug">
          {destinations.map(({ path, label }) => (
            <li key={path}>
              <button
                className={`u089-row${target === path ? " on" : ""}`}
                type="button"
                disabled={Boolean(target)}
                onClick={() => go(path)}
              >
                <code>{path}</code>
                <small>
                  {path === "/" ? t("notFound.backToDashboard") : label}
                </small>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
