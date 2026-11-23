/**
 * Review & Export — nối backend thật: draft + claims + approval + DOCX export.
 * Thay seed claims bằng DraftInfo từ API; giữ layout 3 cột của frontendvip.
 */
import {
  Check,
  ChevronDown,
  FileDown,
  FileText,
  MessageSquare,
  ShieldCheck,
  ThumbsDown,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  approveDraft,
  downloadDocx,
  exportDocx,
  generateDraft,
  getApproval,
  getDraft,
  getExportHistory,
  type ApprovalInfo,
  type DraftInfo,
  type ExportRecord,
  type GeneratorClaim,
} from "@/lib/api";

type ClaimStatus = "Verified" | "Needs Review" | "Unsupported" | "Rejected";

const STATUS_STYLES: Record<string, string> = {
  supported: "bg-emerald-100 text-emerald-700",
  partially_supported: "bg-amber-100 text-amber-700",
  unsupported: "bg-rose-100 text-rose-700",
};

const CLAIM_BADGE: Record<string, ClaimStatus> = {
  supported: "Verified",
  partially_supported: "Needs Review",
  unsupported: "Unsupported",
};

export default function ReviewExport() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session") ?? "";
  const [draft, setDraft] = useState<DraftInfo | null>(null);
  const [approval, setApproval] = useState<ApprovalInfo | null>(null);
  const [exports, setExports] = useState<ExportRecord[]>([]);
  const [selectedClaim, setSelectedClaim] = useState<ClaimRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!sessionId) return;
    try {
      const d = await getDraft(sessionId);
      if (d.generation_status === "no_draft" || !d.draft_id) {
        setDraft(null);
        setApproval(null);
        setExports([]);
        return;
      }
      setDraft(d);
      const ap = await getApproval(sessionId, d.draft_id).catch(() => null);
      // approval chỉ hợp lệ khi hash khớp draft hiện hành (FR-APR-04b)
      setApproval(ap && ap.status === "Active" ? ap : null);
      if (ap && ap.status === "Active") {
        setExports(await getExportHistory(sessionId, ap.approval_id).catch(() => []));
      } else {
        setExports([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load draft");
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleApprove() {
    if (!draft?.draft_id || !sessionId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const ap = await approveDraft(sessionId, draft.draft_id);
      setApproval(ap);
      setDraft((prev) => (prev ? { ...prev, status: "Approved" } : prev));
      setMessage(
        `Approved — snapshot #${ap.approval_id} · hash ${ap.approved_content_hash.slice(0, 12)}… · corpus v${ap.approved_corpus_version}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    if (!draft?.draft_id || !sessionId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await exportDocx(sessionId, draft.draft_id);
      downloadDocx(result);
      setExports(await getExportHistory(sessionId, result.approval_id));
      setMessage(
        `Exported ${result.file_name} (export #${result.export_id}, file hash ${result.export_file_hash.slice(0, 12)}…)`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate() {
    if (!sessionId) return;
    setBusy(true);
    setError("");
    try {
      const d = await generateDraft(sessionId);
      setDraft(d);
      setApproval(null);
      toast.success(
        d.generation_status === "completed"
          ? `Draft ${d.draft_id} — ${d.unsupported_count} claim unsupported`
          : `Generate failed: ${d.generation_error ?? d.generation_status}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generate failed");
    } finally {
      setBusy(false);
    }
  }

  type ClaimRow = GeneratorClaim & { status: ClaimStatus; id: number };
  const claims: ClaimRow[] =
    (draft?.claims ?? []).map((c, i) => ({
      ...c,
      id: i + 1,
      status: CLAIM_BADGE[c.support_status] ?? "Unsupported",
    }));
  const unsupported = claims.filter((c) => c.status === "Unsupported");
  const resolved = claims.filter(
    (c) => c.status === "Verified" || c.status === "Rejected",
  ).length;
  const canExport = approval !== null && !unsupported.length;

  if (!sessionId) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 p-6">
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground">
          Pick a Research Session to review. None yet? Open{" "}
          <a href="/" className="underline">
            Dashboard
          </a>{" "}
          first.
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-slate-50">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b bg-white px-5 py-3">
        <div className="min-w-[240px] flex-1">
          <p className="text-xs text-muted-foreground">Review & Export</p>
          <h2 className="text-base font-semibold">
            {draft?.draft_id ? `Draft #${draft.draft_id}` : "No draft yet"}
          </h2>
        </div>
        {draft && (
          <Badge variant="secondary" className="bg-slate-100 text-slate-700">
            {draft.status} · corpus v{draft.corpus_version}
          </Badge>
        )}
        <span className="text-xs text-muted-foreground">
          {resolved}/{claims.length} claims resolved
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={handleGenerate}
          disabled={busy}
        >
          <ShieldCheck className="size-4" /> Generate / Rebuild
        </Button>
      </div>

      {message && (
        <div className="border-b bg-emerald-50 px-5 py-2 text-xs text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="border-b bg-red-50 px-5 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {unsupported.length > 0 && (
        <div className="border-b bg-rose-50 px-5 py-2 text-xs text-rose-700">
          ⚠ {unsupported.length} unsupported claim(s) — Approve is blocked (FR-APR-09).
          Fix or remove them in Research Chat first.
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Claims list */}
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-r bg-white p-4 lg:block">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Claims · {claims.length}
            </p>
            <Badge className="bg-amber-100 text-amber-700">
              {claims.length - resolved} open
            </Badge>
          </div>
          {claims.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No claims yet. Generate a draft from Research Chat first.
            </p>
          )}
          {claims.map((claim) => (
            <button
              key={claim.id}
              onClick={() => setSelectedClaim(claim)}
              className={`mb-2 w-full rounded-lg border p-3 text-left ${
                selectedClaim?.id === claim.id
                  ? "border-primary bg-indigo-50/70"
                  : "border-slate-200 bg-white hover:border-indigo-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500">
                  Claim {claim.id}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    STATUS_STYLES[claim.support_status]
                  }`}
                >
                  {claim.support_status}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-4 text-slate-700">
                {claim.claim_text}
              </p>
            </button>
          ))}
        </aside>

        {/* Draft content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-3xl">
            {!draft?.draft_id ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground">
                No draft yet — you need a Confirmed Corpus, then Generate in Research
                Chat.
              </div>
            ) : (
              <Card className="overflow-hidden border-slate-200 shadow-sm">
                <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Literature Review Synthesis
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {approval
                      ? `Snapshot #${approval.approval_id} · Active`
                      : "Not approved yet"}
                  </span>
                </div>
                <article className="space-y-4 p-7 sm:p-10">
                  <div className="text-center">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                      Literature review
                    </p>
                  </div>
                  {draft.content.split("\n").map((para, i) =>
                    para.trim() ? (
                      <p key={i} className="text-[15px] leading-7 text-slate-700">
                        {para}
                      </p>
                    ) : null,
                  )}
                </article>
                <div className="flex items-center justify-between border-t bg-slate-50 px-6 py-3 text-xs text-muted-foreground">
                  <span>
                    content hash {draft.content_hash.slice(0, 16)}… · corpus v
                    {draft.corpus_version}
                  </span>
                  <span>APA 7</span>
                </div>
              </Card>
            )}
          </div>
        </main>

        {/* Evidence inspector + export */}
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l bg-white p-4 xl:block">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-100 text-primary">
              <ShieldCheck className="size-4" />
            </div>
            <div>
              <p className="text-sm font-semibold">Claim inspector</p>
              <p className="text-xs text-muted-foreground">
                {selectedClaim ? `Claim ${selectedClaim.id}` : "Chọn claim"}
              </p>
            </div>
          </div>

          {selectedClaim && (
            <Card className="border-slate-200 p-4 shadow-none">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Claim review
                </p>
                <span
                  className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                    STATUS_STYLES[selectedClaim.support_status]
                  }`}
                >
                  {selectedClaim.support_status}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium leading-5 text-slate-800">
                {selectedClaim.claim_text}
              </p>
              {selectedClaim.evidence_snippets.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Evidence passage
                  </p>
                  {selectedClaim.evidence_snippets.map((snippet, i) => (
                    <p
                      key={i}
                      className="mt-2 border-l-2 border-emerald-400 pl-3 text-xs italic leading-5 text-slate-600"
                    >
                      “{snippet}”
                    </p>
                  ))}
                </div>
              )}
              {selectedClaim.paper_ids.length > 0 && (
                <dl className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Sources</dt>
                    <dd className="text-primary">
                      {selectedClaim.paper_ids.join(", ")}
                    </dd>
                  </div>
                </dl>
              )}
              {selectedClaim.support_status === "unsupported" && (
                <div className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-rose-800">
                    <X className="size-3.5" /> Unsupported claim
                  </div>
                  <p className="mt-1 text-[11px] text-rose-700">
                    No source supports this claim. Approve stays blocked until you fix
                    or remove it.
                  </p>
                </div>
              )}
            </Card>
          )}

          {exports.length > 0 && (
            <Card className="mt-3 border-slate-200 p-4 shadow-none">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Lịch sử Export
              </p>
              <ul className="mt-2 space-y-2 text-xs">
                {exports.map((ex) => (
                  <li key={ex.export_id} className="rounded-lg border border-slate-200 p-2.5">
                    <span className="font-medium">#{ex.export_id}</span> {ex.file_name}
                    <span className="block text-[10px] text-zinc-400">
                      hash {ex.export_file_hash.slice(0, 12)}… ·{" "}
                      {new Date(ex.exported_at).toLocaleString("vi-VN")}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>

      {/* Footer actions */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-white px-5 py-3">
        <div className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">
          <FileText className="size-4" /> content hash {draft?.content_hash.slice(0, 16) ?? "—"}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleApprove}
          disabled={busy || !draft?.draft_id || unsupported.length > 0}
          title={unsupported.length > 0 ? "Còn claim unsupported (FR-APR-09)" : "Tạo Approval Snapshot"}
        >
          <Check className="size-4" />
          {approval && !unsupported.length ? `Approved ✓ #${approval.approval_id}` : "Approve"}
        </Button>
        <Button size="sm" onClick={handleExport} disabled={busy || !canExport}>
          <FileDown className="size-4" /> Export DOCX
        </Button>
      </div>
      {!canExport && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 -translate-x-1/2 rounded-full bg-navy px-4 py-2 text-xs text-white shadow-lg">
          {unsupported.length > 0
            ? "Resolve unsupported claims to enable export"
            : "Approve the draft to enable final export"}
        </div>
      )}
    </div>
  );
}
