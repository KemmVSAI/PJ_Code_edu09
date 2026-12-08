// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
import "./lucian-empty-search.css";

interface LucianEmptySearchProps {
  title: string;
  description: string;
  resetLabel: string;
  suggestions: string[];
  showReset: boolean;
  onReset: () => void;
  onSuggestion: (term: string) => void;
}

export function LucianEmptySearch({
  title,
  description,
  resetLabel,
  suggestions,
  showReset,
  onReset,
  onSuggestion,
}: LucianEmptySearchProps) {
  return (
    <div className="ux u092 empty">
      <div className="u092-none">
        <div className="u092-art" aria-hidden="true">
          <svg viewBox="0 0 150 92">
            <path className="u092-shelf" d="M8 30h134M8 56h134M8 82h134" />
            <g className="u092-lens">
              <circle cx="34" cy="38" r="20" />
              <path className="gl" d="M24 30a12 12 0 0 1 8-5" />
              <path d="M48 52l14 14" />
            </g>
          </svg>
        </div>
        <h3 className="u092-nt">{title}</h3>
        <p className="u092-ns">{description}</p>
        <div className="u092-sgs">
          {showReset && (
            <button className="u092-sg" type="button" onClick={onReset}>
              <span>{resetLabel}</span>
              <svg viewBox="0 0 15 15" aria-hidden="true">
                <path d="M3 7.5h9M8.5 4l3.5 3.5L8.5 11" />
              </svg>
            </button>
          )}
          {suggestions.map((term) => (
            <button
              key={term}
              className="u092-sg"
              type="button"
              onClick={() => onSuggestion(term)}
            >
              <span>{term}</span>
              <svg viewBox="0 0 15 15" aria-hidden="true">
                <path d="M3 7.5h9M8.5 4l3.5 3.5L8.5 11" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
