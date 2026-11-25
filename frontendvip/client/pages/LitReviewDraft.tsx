/**
 * Draft Editor — nối backend thật thay mock data (FR-APR-03/07).
 *
 * Nguồn dữ liệu: GET /sessions/{id}/draft (content + claims + matrix từ Generator),
 * PATCH /sessions/{id}/draft/content (sửa nội dung → hash mới, status về Pending Review).
 * Chưa có draft → empty state hướng dẫn Generate từ Confirmed Corpus.
 */
import { Check, Save, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { getDraft, updateDraftContent, type DraftInfo } from "@/lib/api";

const SAVED_TIMEOUT_MS = 2200;

export default function LitReviewDraft() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session") ?? "";
  const [draft, setDraft] = useState<DraftInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [noDraft, setNoDraft] = useState(false);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const d = await getDraft(sessionId);
      if (d.generation_status === "no_draft" || !d.draft_id) {
        setNoDraft(true);
        setLoading(false);
        return;
      }
      setDraft(d);
      setContent(d.content);
      setDirty(false);
      setNoDraft(false);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : t("draftEditor.failedLoad"),
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave() {
    if (!draft?.draft_id || !sessionId) return;
    setBusy(true);
    try {
      const updated = await updateDraftContent(sessionId, draft.draft_id, content);
      setDraft(updated);
      setDirty(false);
      setMessage(t("draftEditor.savedMessage"));
      window.setTimeout(() => setMessage(""), SAVED_TIMEOUT_MS);
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : t("draftEditor.saveFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b bg-card px-5 py-3">
        <div className="min-w-[240px] flex-1">
          <p className="text-xs text-muted-foreground">{t("draftEditor.title")}</p>
          <h2 className="text-base font-semibold">
            {draft?.draft_id
              ? `Draft #${draft.draft_id} · corpus v${draft.corpus_version}`
              : t("reviewExport.noDraftYet")}
          </h2>
        </div>
        {draft && (
          <Badge
            variant="secondary"
            className="bg-muted text-foreground"
          >
            {draft.status} ·{" "}
            {dirty ? t("draftEditor.unsavedChanges") : t("draftEditor.synced")}
          </Badge>
        )}
        <Button variant="outline" size="sm" onClick={handleSave} disabled={busy || !dirty}>
          <Save className="size-4" /> {t("common.save")}
        </Button>
        <Button size="sm" asChild>
          <Link to={`/review-export?session=${sessionId}`}>
            {t("draftEditor.sendToReview")} <Send className="size-4" />
          </Link>
        </Button>
      </div>

      {loadError && (
        <div className="border-b border-destructive/30 bg-destructive-soft px-5 py-2 text-xs text-destructive-soft-foreground">
          {loadError}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-3xl">
          {noDraft || !sessionId ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {t("draftEditor.emptyState")}
            </div>
          ) : (
            <Card className="border-border shadow-sm">
              <div className="flex items-center justify-between border-b bg-muted/60 px-6 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("draftEditor.synthesisLabel")} ·{" "}
                  {t("draftEditor.paragraphs", {
                    count: content.split("\n").filter((p) => p.trim()).length,
                  })}
                </span>
                <span className="text-xs text-muted-foreground">
                  hash {draft?.content_hash.slice(0, 16)}… · corpus v
                  {draft?.corpus_version}
                  {dirty && ` · ${t("draftEditor.unsavedChanges")}`}
                </span>
              </div>
              <Textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[420px] resize-y border-0 bg-transparent p-7 sm:p-10 text-[15px] leading-7 shadow-none focus-visible:ring-0"
                aria-label={t("draftEditor.contentAria")}
              />
            </Card>
          )}
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-navy px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-primary dark:text-primary-foreground"
        >
          <Check className="size-3.5 text-success" /> {message}
        </div>
      )}
      {loading && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-muted px-4 py-2 text-xs text-muted-foreground shadow">
          {t("common.loading")}
        </div>
      )}
    </div>
  );
}
