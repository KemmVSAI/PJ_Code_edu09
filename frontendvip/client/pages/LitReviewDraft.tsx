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
import { getDraft, updateDraftContent, type DraftInfo } from "@/lib/api";

const SAVED_TIMEOUT_MS = 2200;

export default function LitReviewDraft() {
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
      setLoadError(err instanceof Error ? err.message : "Failed to load draft");
    } finally {
      setLoading(false);
    }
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
      setMessage("Draft saved — hash mới, status về Pending Review");
      window.setTimeout(() => setMessage(""), SAVED_TIMEOUT_MS);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-50">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b bg-white px-5 py-3">
        <div className="min-w-[240px] flex-1">
          <p className="text-xs text-muted-foreground">Draft Editor</p>
          <h2 className="text-base font-semibold">
            {draft?.draft_id
              ? `Draft #${draft.draft_id} · corpus v${draft.corpus_version}`
              : "No draft yet"}
          </h2>
        </div>
        {draft && (
          <Badge variant="secondary" className="bg-slate-100 text-slate-700">
            {draft.status} · {dirty ? "Unsaved changes" : "Synced"}
          </Badge>
        )}
        <Button variant="outline" size="sm" onClick={handleSave} disabled={busy || !dirty}>
          <Save className="size-4" /> Save
        </Button>
        <Button size="sm" asChild>
          <Link to={`/review-export?session=${sessionId}`}>
            Send to review <Send className="size-4" />
          </Link>
        </Button>
      </div>

      {loadError && (
        <div className="border-b bg-red-50 px-5 py-2 text-xs text-red-700">{loadError}</div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-3xl">
          {noDraft || !sessionId ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground">
              No draft for this session yet. You need a Confirmed Corpus (screening + review papers),
              then click Generate in Review & Export.
            </div>
          ) : (
            <Card className="border-slate-200 shadow-sm">
              <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Literature Review Synthesis ·{" "}
                  {content.split("\n").filter((p) => p.trim()).length} paragraphs
                </span>
                <span className="text-xs text-muted-foreground">
                  hash {draft?.content_hash.slice(0, 16)}… · corpus v{draft?.corpus_version}
                  {dirty && " · Unsaved changes"}
                </span>
              </div>
              <Textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  setDirty(true);
                }}
                className="min-h-[420px] resize-y border-0 bg-transparent p-7 sm:p-10 text-[15px] leading-7 shadow-none focus-visible:ring-0"
                aria-label="Draft content"
              />
            </Card>
          )}
        </div>
      </div>

      {message && (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-navy px-4 py-2 text-xs font-medium text-white shadow-lg">
          <Check className="size-3.5 text-emerald-300" /> {message}
        </div>
      )}
    </div>
  );
}
