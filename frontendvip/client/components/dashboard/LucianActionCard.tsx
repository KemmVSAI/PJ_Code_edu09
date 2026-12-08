// Lucian UX/UI Prompt #425 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#425
import { useRef } from "react";
import "./lucian-dashboard.css";

export function LucianActionCard({
  title,
  action,
  onClick,
  disabled = false,
}: {
  title: string;
  action: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const cardRef = useRef<HTMLElement>(null);

  function moveGlow(event: React.PointerEvent<HTMLElement>) {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty(
      "--mx",
      `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`,
    );
    card.style.setProperty(
      "--my",
      `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`,
    );
  }

  return (
    <div className="ux u425">
      <section ref={cardRef} className="u425-cd" onPointerMove={moveGlow}>
        <i className="b b1" aria-hidden="true" />
        <i className="b b2" aria-hidden="true" />
        <span className="u425-gl" aria-hidden="true" />
        <h2>{title}</h2>
        <button
          className="u425-go"
          type="button"
          onClick={onClick}
          disabled={disabled}
        >
          {action}
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 6h7M6.5 3l3 3-3 3" />
          </svg>
        </button>
      </section>
    </div>
  );
}
