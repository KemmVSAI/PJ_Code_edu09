// Lucian UX/UI Prompt #420 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#420
import "./lucian-gap-hero.css";

interface LucianGapHeroProps {
  title: string;
  description: string;
}

export function LucianGapHero({ title, description }: LucianGapHeroProps) {
  return (
    <div className="ux u420-gap">
      <a className="u420-gap-t" href="#gap-form">
        <span className="u420-gap-ic" aria-hidden="true">
          <svg viewBox="0 0 22 22">
            <path
              className="sa"
              d="M10 3c.5 4 2.5 6 6.5 6.5-4 .5-6 2.5-6.5 6.5-.5-4-2.5-6-6.5-6.5C7.5 9 9.5 7 10 3z"
            />
            <circle
              className="sb"
              cx="17"
              cy="16.5"
              r="1.3"
              fill="currentColor"
              stroke="none"
            />
          </svg>
        </span>
        <span className="u420-gap-copy">
          <h2>{title}</h2>
          <small>{description}</small>
        </span>
      </a>
    </div>
  );
}
