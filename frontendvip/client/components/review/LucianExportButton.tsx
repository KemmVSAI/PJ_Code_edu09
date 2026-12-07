// Lucian UX/UI Prompt #004 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#004
import { useEffect, useState } from "react";
import "./lucian-export.css";

interface LucianExportButtonProps {
  state: "idle" | "run" | "done";
  disabled: boolean;
  label: string;
  runningLabel: string;
  doneLabel: string;
  onClick: () => void;
}

export function LucianExportButton({
  state,
  disabled,
  label,
  runningLabel,
  doneLabel,
  onClick,
}: LucianExportButtonProps) {
  const [visualState, setVisualState] = useState<
    "idle" | "run" | "fold" | "done"
  >(state);
  useEffect(() => {
    if (state !== "done") {
      setVisualState(state);
      return;
    }
    setVisualState("fold");
    const timer = window.setTimeout(() => setVisualState("done"), 650);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <div className="ux u004" data-state={visualState}>
      <button
        type="button"
        className="u004-btn"
        onClick={onClick}
        disabled={disabled}
        aria-label={
          state === "run" ? runningLabel : state === "done" ? doneLabel : label
        }
        aria-busy={state === "run"}
      >
        <span className="u004-track" aria-hidden="true">
          <span className="u004-bar" />
        </span>
        <span className="u004-idle" aria-hidden="true">
          <span className="u004-arw">
            <svg viewBox="0 0 24 24">
              <g className="u004-a">
                <path d="M12 4.5v11M7 11l5 5 5-5" />
              </g>
              <path d="M5 19.5h14" />
            </svg>
          </span>
          <b>{label}</b>
        </span>
        <span className="u004-run" aria-hidden="true">
          <b>{runningLabel}</b>
          <small>DOCX</small>
        </span>
        <span className="u004-ok" aria-hidden="true">
          <i>
            <svg viewBox="0 0 16 16">
              <path d="M3.5 8.4l3 3 6-6.4" />
            </svg>
          </i>
          <span>{doneLabel}</span>
        </span>
      </button>
      <span className="u004-live" role="status">
        {state === "run" ? runningLabel : state === "done" ? doneLabel : ""}
      </span>
    </div>
  );
}
