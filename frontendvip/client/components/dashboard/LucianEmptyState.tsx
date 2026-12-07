// Lucian UX/UI Prompt #440 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#440
import { useEffect, useRef, useState } from "react";
import "./lucian-dashboard.css";

export function LucianEmptyState({
  title,
  doneTitle,
  action,
  onCreate,
}: {
  title: string;
  doneTitle: string;
  action: string;
  onCreate: () => Promise<boolean>;
}) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function create() {
    if (done) return;
    setDone(true);
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 760;
    timer.current = setTimeout(() => {
      void onCreate().then((opened) => {
        if (!opened) setDone(false);
      });
    }, delay);
  }

  return (
    <div className={`ux u440 ${done ? "is-done" : ""}`}>
      <div className="u440-ill" aria-hidden="true">
        <svg className="u440-il" viewBox="0 0 160 120">
          <ellipse className="sh" cx="80" cy="116" rx="50" ry="5" />
          <path
            className="sp"
            d="M138 22l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z"
          />
          <path
            className="sp"
            d="M20 40l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z"
          />
          <path
            className="sp"
            d="M128 70l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"
          />
          <g className="fol">
            <path
              className="bk"
              d="M28 34a8 8 0 0 1 8-8h22a6 6 0 0 1 4.6 2.2l4.6 5.8H124a8 8 0 0 1 8 8v58a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z"
            />
            <g className="doc">
              <rect className="p" x="50" y="24" width="60" height="58" rx="6" />
              <rect
                className="hd"
                x="57"
                y="31"
                width="20"
                height="5"
                rx="2.5"
              />
              <rect
                className="ln"
                x="57"
                y="42"
                width="44"
                height="3.5"
                rx="1.75"
              />
              <rect
                className="ln"
                x="57"
                y="50"
                width="36"
                height="3.5"
                rx="1.75"
              />
            </g>
            <path
              className="fr"
              d="M22 56a8 8 0 0 1 8-8h100a8 8 0 0 1 8 8.6l-4.4 44a8 8 0 0 1-8 7.4H34.4a8 8 0 0 1-8-7.4z"
            />
            <path
              className="fh"
              d="M30 48h100a8 8 0 0 1 8 8.6l-.3 3H22.1l-.1-3.6A8 8 0 0 1 30 48z"
            />
          </g>
        </svg>
        <span className="u440-burst">
          <i
            style={
              {
                "--a": "-60deg",
                "--c": "var(--ux-warn)",
              } as React.CSSProperties
            }
          />
          <i
            style={
              {
                "--a": "-25deg",
                "--c": "var(--ux-mint)",
              } as React.CSSProperties
            }
          />
          <i
            style={
              {
                "--a": "10deg",
                "--c": "var(--ux-accent-2)",
              } as React.CSSProperties
            }
          />
          <i
            style={
              { "--a": "45deg", "--c": "var(--ux-warn)" } as React.CSSProperties
            }
          />
          <i
            style={
              {
                "--a": "-95deg",
                "--c": "var(--ux-accent)",
              } as React.CSSProperties
            }
          />
          <i
            style={
              { "--a": "80deg", "--c": "var(--ux-mint)" } as React.CSSProperties
            }
          />
        </span>
      </div>
      <div className="u440-h">
        <b aria-hidden={done}>{title}</b>
        <b aria-hidden={!done}>{doneTitle}</b>
      </div>
      <button
        type="button"
        className="u440-go"
        onClick={create}
        disabled={done}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        {action}
      </button>
      <p className="u440-live" role="status">
        {done ? doneTitle : ""}
      </p>
    </div>
  );
}
