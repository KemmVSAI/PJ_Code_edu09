import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  checkResearchGap,
  finalizeResearchGap,
  listResearchGaps,
  reviewResearchGapPaper,
  suggestResearchGap,
  type GapInvestigation as GapRecord,
} from "@/lib/api";
import { useTranslation } from "@/i18n";
import { LucianGapHero } from "./LucianGapHero";

export function GapInvestigation({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation();
  const [hypothesis, setHypothesis] = useState("");
  const [query, setQuery] = useState("");
  const [criteria, setCriteria] = useState("");
  const [suggestionEvidence, setSuggestionEvidence] = useState("");
  const [suggestionSourceIds, setSuggestionSourceIds] = useState<string[]>([]);
  const [suggestionRationale, setSuggestionRationale] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [records, setRecords] = useState<GapRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected =
    records.find((item) => item.gap_id === selectedId) ?? records[0];

  useEffect(() => {
    let active = true;
    listResearchGaps(sessionId)
      .then((items) => {
        if (active) setRecords(items);
      })
      .catch((err) => {
        if (active) setError(String(err));
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  async function run(action: () => Promise<GapRecord | void>) {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (result) {
        setRecords((prev) => [
          result,
          ...prev.filter((item) => item.gap_id !== result.gap_id),
        ]);
        setSelectedId(result.gap_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadAudit(record: GapRecord) {
    const blob = new Blob([JSON.stringify(record, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `gap-investigation-${record.gap_id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="gap-workspace flex-1 p-4 md:p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <LucianGapHero title={t("gaps.title")} description={t("gaps.intro")} />
        <div
          id="gap-form"
          className="gap-form scroll-mt-4 space-y-3 rounded-xl border bg-card p-4"
        >
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const suggestion = await suggestResearchGap(sessionId);
                  setHypothesis(suggestion.hypothesis);
                  setQuery(suggestion.search_query);
                  setSuggestionEvidence(
                    `${suggestion.rationale} (${suggestion.source_paper_ids.join(", ")})`,
                  );
                  setSuggestionSourceIds(suggestion.source_paper_ids);
                  setSuggestionRationale(suggestion.rationale);
                })
              }
            >
              {t("gaps.suggest")}
            </Button>
          </div>
          <label className="block text-sm font-medium" htmlFor="gap-hypothesis">
            {t("gaps.hypothesis")}
          </label>
          {suggestionEvidence && (
            <p className="rounded-md bg-muted p-2 text-xs">
              {suggestionEvidence}
            </p>
          )}
          <textarea
            id="gap-hypothesis"
            value={hypothesis}
            onChange={(e) => {
              setHypothesis(e.target.value);
              setSuggestionEvidence("");
              setSuggestionRationale("");
              setSuggestionSourceIds([]);
            }}
            rows={3}
            className="w-full rounded-md border bg-background p-2 text-sm"
          />
          <label className="block text-sm font-medium" htmlFor="gap-query">
            {t("gaps.query")}
          </label>
          <input
            id="gap-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-md border bg-background p-2 text-sm"
          />
          <label className="block text-sm font-medium" htmlFor="gap-criteria">
            {t("gaps.criteria")}
          </label>
          <textarea
            id="gap-criteria"
            value={criteria}
            onChange={(e) => setCriteria(e.target.value)}
            rows={2}
            className="w-full rounded-md border bg-background p-2 text-sm"
          />
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              {t("gaps.yearFrom")}
              <input
                id="gap-year-from"
                name="yearFrom"
                type="number"
                min="1900"
                max="2100"
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                className="mt-1 block w-32 rounded-md border bg-background p-2"
              />
            </label>
            <label className="text-sm">
              {t("gaps.yearTo")}
              <input
                id="gap-year-to"
                name="yearTo"
                type="number"
                min="1900"
                max="2100"
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
                className="mt-1 block w-32 rounded-md border bg-background p-2"
              />
            </label>
          </div>
          <Button
            disabled={
              busy ||
              hypothesis.trim().length < 10 ||
              query.trim().length < 3 ||
              criteria.trim().length < 5 ||
              (!!yearFrom && !!yearTo && Number(yearFrom) > Number(yearTo))
            }
            onClick={() =>
              run(() =>
                checkResearchGap(
                  sessionId,
                  hypothesis.trim(),
                  query.trim(),
                  criteria.trim(),
                  yearFrom ? Number(yearFrom) : undefined,
                  yearTo ? Number(yearTo) : undefined,
                  suggestionRationale,
                  suggestionSourceIds,
                ),
              )
            }
          >
            {busy ? t("gaps.working") : t("gaps.check")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t("gaps.searchScope")}
          </p>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {records.length > 1 && (
          <label className="block text-sm">
            {t("gaps.previous")}
            <select
              id="gap-record-select"
              name="gapRecord"
              className="ml-2 max-w-full rounded-md border bg-background p-2"
              value={selected?.gap_id ?? ""}
              onChange={(e) => setSelectedId(Number(e.target.value))}
            >
              {records.map((item) => (
                <option key={item.gap_id} value={item.gap_id}>
                  #{item.gap_id} · {item.hypothesis.slice(0, 70)}
                </option>
              ))}
            </select>
          </label>
        )}
        {selected && (
          <section
            className="gap-result space-y-4 rounded-xl border bg-card p-4"
            aria-label={t("gaps.result")}
          >
            <h3 className="font-semibold">{selected.hypothesis}</h3>
            {selected.rationale && (
              <p className="text-sm">
                {selected.rationale} ({selected.source_paper_ids.join(", ")})
              </p>
            )}
            <p className="text-sm">
              <span className="font-medium">{t("gaps.criteria")}:</span>{" "}
              {selected.eligibility_criteria}
            </p>
            <p
              role="status"
              aria-atomic="true"
              className="rounded-md bg-muted p-3 text-sm"
            >
              {t(`gaps.assessment.${selected.assessment}`)} ·{" "}
              {t(`gaps.status.${selected.status}`)}
            </p>
            <p className="text-xs text-muted-foreground">
              {selected.scope_note}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadAudit(selected)}
            >
              {t("gaps.download")}
            </Button>
            <div>
              <h4 className="text-sm font-semibold">{t("gaps.audit")}</h4>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {selected.search_runs.map((run, index) => (
                  <li key={index}>
                    {run.source} · {run.searched_at} · “{run.query}” ·{" "}
                    {run.year_from ?? "*"}–{run.year_to ?? "*"} ·{" "}
                    {run.total_results} {t("gaps.total")}, {run.max_results}{" "}
                    {t("gaps.limit")}
                    {run.error && (
                      <span className="text-destructive"> · {run.error}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3">
              {selected.papers.map((paper) => (
                <article key={paper.paper_id} className="rounded-lg border p-3">
                  <a
                    className="font-medium text-primary underline-offset-2 hover:underline"
                    href={paper.openalex_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {paper.title}
                  </a>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {paper.year ?? "?"} · {paper.doi || paper.paper_id} ·{" "}
                    {paper.source_type}
                  </p>
                  {paper.abstract && (
                    <p className="mt-2 line-clamp-4 text-sm">
                      {paper.abstract}
                    </p>
                  )}
                  <label
                    className="mt-3 block text-xs"
                    htmlFor={`gap-note-${paper.paper_id}`}
                  >
                    {t("gaps.reviewNote")}
                  </label>
                  <input
                    id={`gap-note-${paper.paper_id}`}
                    value={
                      reviewNotes[paper.paper_id] ?? paper.review?.note ?? ""
                    }
                    onChange={(e) =>
                      setReviewNotes((prev) => ({
                        ...prev,
                        [paper.paper_id]: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-md border bg-background p-2 text-sm"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs">
                      {paper.review
                        ? t(`gaps.decision.${paper.review.decision}`)
                        : t("gaps.unreviewed")}
                    </span>
                    {(
                      ["addresses", "does_not_address", "unclear"] as const
                    ).map((decision) => (
                      <Button
                        key={decision}
                        size="sm"
                        variant={
                          paper.review?.decision === decision
                            ? "default"
                            : "outline"
                        }
                        disabled={
                          busy ||
                          selected.stale ||
                          (decision !== "unclear" &&
                            !(
                              reviewNotes[paper.paper_id] ??
                              paper.review?.note ??
                              ""
                            ).trim())
                        }
                        onClick={() =>
                          run(() =>
                            reviewResearchGapPaper(
                              sessionId,
                              selected.gap_id,
                              paper.paper_id,
                              decision,
                              (
                                reviewNotes[paper.paper_id] ??
                                paper.review?.note ??
                                ""
                              ).trim(),
                            ),
                          )
                        }
                      >
                        {t(`gaps.decision.${decision}`)}
                      </Button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button
                disabled={
                  busy ||
                  selected.assessment !==
                    "no_counterexample_in_searched_results"
                }
                onClick={() =>
                  run(() =>
                    finalizeResearchGap(
                      sessionId,
                      selected.gap_id,
                      "bounded_gap",
                    ),
                  )
                }
              >
                {t("gaps.approveBounded")}
              </Button>
              <Button
                variant="outline"
                disabled={
                  busy || selected.assessment !== "counterexample_found"
                }
                onClick={() =>
                  run(() =>
                    finalizeResearchGap(sessionId, selected.gap_id, "refuted"),
                  )
                }
              >
                {t("gaps.markRefuted")}
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
