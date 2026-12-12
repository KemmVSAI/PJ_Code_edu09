/**
 * Review & Export — nối backend thật: draft + claims + approval + DOCX export.
 * Thay seed claims bằng DraftInfo từ API; giữ layout 3 cột của frontendvip.
 */
import { Check, FileText, ShieldCheck, X } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  CitationPreview,
  EvidencePanel,
} from "@/components/review/CitationPreview";
import { resolveCitation } from "@/components/review/citation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import "./workspace-pages.css";

import { Badge } from "@/components/ui/badge";
import { LucianExportButton } from "@/components/review/LucianExportButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { STATUS_CHIP_STYLES } from "@/components/research/research-ui";
import { formatDate, useTranslation } from "@/i18n";
import { Loader2 } from "lucide-react";
import {
  approveDraft,
  getCorpus,
  downloadDocx,
  exportDocx,
  type ReferenceFormat,
  generateDraft,
  getApproval,
  getDraft,
  getExportHistory,
  updateDraftContent,
  updateDraftClaims,
  verifyDraftClaims,
  type ApprovalInfo,
  type DraftInfo,
  type ExportRecord,
  type GeneratorClaim,
  type Paper,
} from "@/lib/api";

type ClaimStatus = "Verified" | "Needs Review" | "Unsupported" | "Rejected";

const STATUS_STYLES: Record<string, string> = {
  supported: STATUS_CHIP_STYLES.success,
  partially_supported: STATUS_CHIP_STYLES.warning,
  unsupported: STATUS_CHIP_STYLES.danger,
};

const CLAIM_BADGE: Record<string, ClaimStatus> = {
  supported: "Verified",
  partially_supported: "Needs Review",
  unsupported: "Unsupported",
};

const CLAIM_STATUS_KEYS: Record<ClaimStatus, string> = {
  Verified: "reviewExport.verified",
  "Needs Review": "reviewExport.needsReview",
  Unsupported: "reviewExport.unsupported",
  Rejected: "reviewExport.unsupported",
};

function renderDraftBlocks(
  markdown: string,
  renderMarker: (index: number, key: number) => ReactNode,
) {
  const renderCitations = (value: string) =>
    value.split(/(\[P\d+\])/gi).map((part, index) => {
      const citation = /^\[P(\d+)\]$/i.exec(part);
      return citation ? renderMarker(Number(citation[1]), index) : part;
    });
  return markdown
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, index) => {
      const heading = block.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        const Heading = heading[1].length <= 2 ? "h3" : "h4";
        return (
          <Heading
            key={index}
            className="pt-2 text-base font-semibold text-foreground"
          >
            {renderCitations(heading[2])}
          </Heading>
        );
      }
      const lines = block.split("\n");
      if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
        return (
          <ul
            key={index}
            className="list-disc space-y-1 pl-5 text-[15px] leading-7 text-foreground"
          >
            {lines.map((line, itemIndex) => (
              <li key={itemIndex}>
                {renderCitations(line.replace(/^\s*[-*]\s+/, ""))}
              </li>
            ))}
          </ul>
        );
      }
      return (
        <p
          key={index}
          className="whitespace-pre-wrap text-[15px] leading-7 text-foreground"
        >
          {renderCitations(block.replace(/\*\*(.+?)\*\*/g, "$1"))}
        </p>
      );
    });
}

export default function ReviewExport() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session") ?? "";
  const [draft, setDraft] = useState<DraftInfo | null>(null);
  const [corpusPapers, setCorpusPapers] = useState<Paper[]>([]);
  const [approval, setApproval] = useState<ApprovalInfo | null>(null);
  const [exports, setExports] = useState<ExportRecord[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const closeInspector = useCallback(() => {
    setSelectedIndex(null);
    setSelectedClaim(null);
  }, []);
  useEffect(() => closeInspector(), [sessionId, closeInspector]);
  const [selectedClaim, setSelectedClaim] = useState<ClaimRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [referenceFormat, setReferenceFormat] =
    useState<ReferenceFormat>("apa");
  const [exportState, setExportState] = useState<"idle" | "run" | "done">(
    "idle",
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Draft Editor tích hợp (yêu cầu gộp 30/11): sửa nội dung ngay trong trang —
  // không cần trang Draft Editor riêng. Chỉ cho sửa khi chưa Approved (hash
  // khớp approval — sửa sau Approve sẽ invalidate snapshot, FR-APR-04b).
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  // Precondition (yêu cầu 30/11): user cần biết paper đã chọn/duyệt chưa —
  // corpus rỗng thì Generate chắc chắn 422, disable nút + hiển thị hướng dẫn.
  const [corpusCount, setCorpusCount] = useState<number | null>(null);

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
      // Draft Editor tích hợp: đồng bộ content state khi load draft mới
      setContent(d.content);
      setDirty(false);
      setEditing(false);
      const ap = await getApproval(sessionId, d.draft_id).catch(() => null);
      // approval chỉ hợp lệ khi hash khớp draft hiện hành (FR-APR-04b)
      setApproval(ap && ap.status === "Active" ? ap : null);
      if (ap && ap.status === "Active") {
        setExports(
          await getExportHistory(sessionId, ap.approval_id).catch(() => []),
        );
      } else {
        setExports([]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("draftEditor.failedLoad"),
      );
    } finally {
      // Precondition: luôn fetch corpus count (kể cả khi chưa có draft)
      await getCorpus(sessionId)
        .then((papers) => {
          setCorpusCount(papers.length);
          setCorpusPapers(papers);
        })
        .catch(() => setCorpusCount(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setExportState("idle");
  }, [sessionId, draft?.draft_id, approval?.approval_id]);

  // Draft Editor tích hợp (yêu cầu gộp 30/11): save content qua PATCH —
  // BE hash tính lại + status về Pending Review → approval stale chặn export.
  async function handleSaveDraft() {
    if (!draft?.draft_id || !sessionId || !dirty) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const updated = await updateDraftContent(
        sessionId,
        draft.draft_id,
        content,
      );
      setDraft(updated);
      setDirty(false);
      setEditing(false);
      // Sửa draft → approval cũ stale (hash không khớp) — reload để panel
      // cập nhật đúng trạng thái (cái này thay đổi, cái kia phải theo).
      await load();
      setMessage(t("draftEditor.savedMessage"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("draftEditor.saveFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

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
        t("reviewExport.approvedMessage", {
          id: ap.approval_id,
          hash: ap.approved_content_hash.slice(0, 12),
          version: ap.approved_corpus_version,
        }),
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
    setExportState("run");
    setError("");
    setMessage("");
    try {
      const result = await exportDocx(
        sessionId,
        draft.draft_id,
        referenceFormat,
      );
      downloadDocx(result);
      setExportState("done");
      setExports(await getExportHistory(sessionId, result.approval_id));
      setMessage(
        t("reviewExport.exportedMessage", {
          file: result.file_name,
          id: result.export_id,
          hash: result.export_file_hash.slice(0, 12),
        }),
      );
    } catch (err) {
      setExportState("idle");
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  async function downloadBibliography(format: "bibtex" | "ris") {
    try {
      const token = localStorage.getItem("litreview.token");
      const resp = await fetch(
        `${import.meta.env.VITE_API_URL ?? "http://localhost:8000"}/api/v1/sessions/${sessionId}/${format}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `litreview-${sessionId.slice(0, 8)}.${format === "bibtex" ? "bib" : "ris"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage(t("reviewExport.bibliographyDownloaded"));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function handleGenerate() {
    if (!sessionId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setGenerationFailed(false);
      const d = await generateDraft(sessionId);
      if (d.generation_status !== "completed" || !d.draft_id) {
        setGenerationFailed(true);
        const failure = t("reviewExport.generateFailed");
        setError(failure);
        toast.error(failure);
        return;
      }
      setDraft(d);
      closeInspector();
      setApproval(null);
      // Fix bug user report 05/12: khung draft trơ chữ mờ sau Generate —
      // content state không được đổ (chỉ load() mới set) → article rỗng.
      // Đồng bộ content + thoát editing để preview hiện NGAY, không cần F5.
      setContent(d.content);
      setEditing(false);
      setDirty(false);
      toast.success(
        t("reviewExport.generateDone", {
          id: d.draft_id,
          count: d.unsupported_count,
        }),
      );
    } catch {
      setGenerationFailed(true);
      setError(t("reviewExport.generateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function saveClaimEdit() {
    if (!draft?.draft_id || !selectedClaim) return;
    setBusy(true);
    setError("");
    try {
      const claims = [...draft.claims];
      claims[selectedClaim.id - 1] = {
        ...claims[selectedClaim.id - 1],
        claim_text: selectedClaim.claim_text,
      };
      claims[selectedClaim.id - 1].original_claim_text =
        draft.claims[selectedClaim.id - 1].claim_text;
      const updated = await updateDraftClaims(
        sessionId,
        draft.draft_id,
        claims,
      );
      setDraft(updated);
      const saved = updated.claims[selectedClaim.id - 1];
      setSelectedClaim({
        ...saved,
        id: selectedClaim.id,
        status: CLAIM_BADGE[saved.support_status] ?? "Unsupported",
      });
      setApproval(null);
      setMessage(t("reviewExport.claimSaved"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("reviewExport.claimSaveFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeClaim() {
    if (!draft?.draft_id || !selectedClaim) return;
    setBusy(true);
    setError("");
    try {
      const claims = draft.claims.filter(
        (_, index) => index !== selectedClaim.id - 1,
      );
      const updated = await updateDraftClaims(
        sessionId,
        draft.draft_id,
        claims,
      );
      setDraft(updated);
      closeInspector();
      setApproval(null);
      setMessage(t("reviewExport.claimRemoved"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("reviewExport.claimSaveFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function verifyClaims() {
    if (!draft?.draft_id) return;
    setBusy(true);
    setError("");
    try {
      if (!selectedClaim) return;
      const updated = await verifyDraftClaims(
        sessionId,
        draft.draft_id,
        selectedClaim.id - 1,
      );
      setDraft(updated);
      if (selectedClaim) {
        const claim = updated.claims[selectedClaim.id - 1];
        setSelectedClaim(
          claim
            ? {
                ...claim,
                id: selectedClaim.id,
                status: CLAIM_BADGE[claim.support_status] ?? "Unsupported",
              }
            : null,
        );
      }
      setApproval(null);
      setMessage(t("reviewExport.claimsVerified"));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("reviewExport.claimVerifyFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  type ClaimRow = GeneratorClaim & { status: ClaimStatus; id: number };
  const claims: ClaimRow[] = (draft?.claims ?? []).map((c, i) => ({
    ...c,
    id: i + 1,
    status: CLAIM_BADGE[c.support_status] ?? "Unsupported",
  }));
  const unsupported = claims.filter((c) => c.status === "Unsupported");
  const resolved = claims.filter(
    (c) => c.status === "Verified" || c.status === "Rejected",
  ).length;
  const canExport =
    approval !== null && claims.length > 0 && !unsupported.length;
  const citationAt = (index: number) =>
    resolveCitation(index, draft?.matrix ?? [], corpusPapers, claims);
  const source = selectedIndex === null ? null : citationAt(selectedIndex);
  const evidence = source?.quotes ?? selectedClaim?.evidence_snippets ?? [];
  const sourceUrl =
    source?.paper?.best_pdf_url ||
    source?.paper?.openalex_url ||
    source?.paper?.landing_page_url;
  function renderMarker(index: number, key: number) {
    const item = citationAt(index);
    return (
      <CitationPreview
        key={key}
        source={item}
        onOpen={() => {
          setSelectedIndex(index);
          setSelectedClaim(item.claim ?? null);
        }}
      />
    );
  }

  if (!sessionId) {
    return (
      <div className="workspace-backdrop flex h-full items-center justify-center bg-background p-6">
        <div className="workspace-empty flex max-w-lg flex-col items-center gap-3 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <FileText className="size-5" />
          </span>
          {t("reviewExport.noSession")}{" "}
          <Link to="/" className="underline">
            {t("reviewExport.dashboard")}
          </Link>
          .
        </div>
      </div>
    );
  }

  return (
    <div className="review-workspace ux flex h-full min-h-0 flex-col bg-background">
      {/* Header */}
      <div className="review-header flex shrink-0 flex-wrap items-center gap-3 border-b bg-card px-5 py-3">
        <div className="min-w-[240px] flex-1">
          <p className="text-xs text-muted-foreground">
            {t("reviewExport.title")}
          </p>
          <h2 className="text-base font-semibold">
            {draft?.draft_id
              ? `Draft #${draft.draft_id}`
              : t("reviewExport.noDraftYet")}
          </h2>
        </div>
        {draft && (
          <Badge variant="secondary" className="bg-muted text-foreground">
            {draft.status} · corpus v{draft.corpus_version}
          </Badge>
        )}
        <span className="text-xs text-muted-foreground tabular-nums">
          {t("reviewExport.claimsResolved", {
            resolved,
            total: claims.length,
          })}
        </span>
        {/* Step checklist (yêu cầu 30/11): user thấy mình đang ở bước nào trong
            4 bước bắt buộc — ✓ xanh / • xám. Không hiện ✗ đỏ (chưa làm ≠ sai). */}
        <span
          className="hidden items-center gap-1.5 text-[11px] md:flex"
          aria-label={t("reviewExport.stepChecklist")}
        >
          {[
            {
              label: t("reviewExport.stepCorpus"),
              done: corpusCount !== null && corpusCount > 0,
            },
            {
              label: t("reviewExport.stepDraft"),
              done: Boolean(draft?.draft_id),
            },
            {
              label: t("reviewExport.stepApprove"),
              done: Boolean(approval),
            },
            {
              label: t("reviewExport.stepExport"),
              done: exports.length > 0,
            },
          ].map(({ label, done }) => (
            <span
              key={label}
              className={cn(
                "rounded-full border px-2 py-0.5 font-medium",
                done
                  ? "border-success/40 bg-success-soft text-success-soft-foreground"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {done ? "✓" : "•"} {label}
            </span>
          ))}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditing((prev) => !prev);
            if (editing && draft) setContent(draft.content); // Hủy bỏ — khôi phục nội dung
            setDirty(false);
          }}
          disabled={busy || !draft?.draft_id || Boolean(approval)}
          title={
            approval
              ? t("draftEditor.lockedAfterApproval")
              : t("draftEditor.editTooltip")
          }
        >
          <FileText className="size-4" />
          {editing ? t("draftEditor.cancelEdit") : t("draftEditor.editContent")}
        </Button>
        {editing && (
          <Button size="sm" onClick={handleSaveDraft} disabled={busy || !dirty}>
            <Check className="size-4" /> {t("draftEditor.saveContent")}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={handleGenerate}
          disabled={busy || editing || corpusCount === 0}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <ShieldCheck className="size-4" />
          )}{" "}
          {busy
            ? t("reviewExport.generating")
            : t("reviewExport.generateRebuild")}
        </Button>
      </div>

      {draft?.draft_id && !claims.length && (
        <p role="alert" className="px-5 py-2 text-sm text-destructive">
          {t("reviewExport.emptyClaims")}
        </p>
      )}
      {message && (
        <div className="border-b bg-success-soft px-5 py-2 text-xs text-success-soft-foreground">
          {message}
        </div>
      )}
      {error && (
        <div className="border-b border-destructive/30 bg-destructive-soft px-5 py-2 text-xs text-destructive-soft-foreground">
          {error}
          {generationFailed && error === t("reviewExport.generateFailed") && (
            <Button
              className="ml-2"
              size="sm"
              variant="outline"
              onClick={handleGenerate}
              disabled={busy || editing || corpusCount === 0}
            >
              {t("common.retry")}
            </Button>
          )}
        </div>
      )}
      {/* Precondition banner (yêu cầu 30/11) + nút hành động: user biết mình
          đang ở đâu trong flow VÀ biết bấm đi đâu để khắc phục */}
      {corpusCount === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-warning-soft px-5 py-2 text-xs text-warning-soft-foreground">
          <span>{t("reviewExport.preconditionCorpus")}</span>
          <Link
            to={`/research-chat?session=${sessionId}`}
            className="rounded-md border border-warning-soft-foreground/30 px-2 py-1 font-semibold hover:bg-warning-soft-foreground/10"
          >
            {t("reviewExport.goToScreening")} →
          </Link>
        </div>
      )}
      {corpusCount !== null && corpusCount > 0 && unsupported.length > 0 && (
        <div className="border-b bg-destructive-soft px-5 py-2 text-xs text-destructive-soft-foreground">
          {t("reviewExport.unsupportedBanner", { count: unsupported.length })}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Claims list */}
        <aside className="review-claims max-h-48 w-full shrink-0 overflow-y-auto border-b bg-card p-4 lg:max-h-none lg:w-72 lg:border-b-0 lg:border-r">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("reviewExport.claims")} · {claims.length}
            </p>
            <Badge className={STATUS_CHIP_STYLES.warning}>
              {claims.length - resolved} {t("reviewExport.open")}
            </Badge>
          </div>
          {claims.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {t("reviewExport.noClaims")}
            </p>
          )}
          {claims.map((claim) => (
            <button
              key={claim.id}
              onClick={() => {
                setSelectedIndex(null);
                setSelectedClaim(claim);
              }}
              className={`mb-2 w-full cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                selectedClaim?.id === claim.id
                  ? "border-primary bg-accent"
                  : "border-border bg-card hover:border-primary/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("reviewExport.claim", { id: claim.id })}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    STATUS_STYLES[claim.support_status]
                  }`}
                >
                  {claim.support_status}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-4 text-foreground">
                {claim.claim_text}
              </p>
              {claim.nli_note && (
                <p className="mt-1 line-clamp-1 text-[10px] italic text-warning">
                  {claim.nli_note}
                </p>
              )}
            </button>
          ))}
          {exports.length > 0 && (
            <Card className="mt-3 border-border p-4 shadow-none">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t("reviewExport.exportHistory")}
              </p>
              <ul className="mt-2 space-y-2 text-xs">
                {exports.map((ex) => (
                  <li
                    key={ex.export_id}
                    className="rounded-lg border border-border p-2.5"
                  >
                    <span className="font-medium">#{ex.export_id}</span>{" "}
                    {ex.file_name}
                    <span className="block text-[10px] text-muted-foreground">
                      hash {ex.export_file_hash.slice(0, 12)}… ·{" "}
                      {formatDate(ex.exported_at, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>

        {/* Draft content */}
        <main className="review-canvas min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-3xl">
            {!draft?.draft_id ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                <p>{error || t("reviewExport.draftContentEmpty")}</p>
                {corpusCount !== null && corpusCount > 0 && (
                  <Button
                    className="mt-4"
                    size="sm"
                    onClick={() => void handleGenerate()}
                    disabled={busy}
                  >
                    {busy
                      ? t("reviewExport.generating")
                      : t("reviewExport.generateRebuild")}
                  </Button>
                )}
              </div>
            ) : (
              <Card className="review-document overflow-hidden border-border shadow-sm">
                <div className="flex items-center justify-between border-b bg-muted/60 px-6 py-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("reviewExport.synthesisLabel")}
                    {dirty && (
                      <span className="ml-2 text-warning-soft-foreground">
                        {t("draftEditor.unsavedChanges")}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {approval
                      ? t("reviewExport.snapshotActive", {
                          id: approval.approval_id,
                        })
                      : t("reviewExport.notApprovedYet")}
                  </span>
                </div>
                {editing && !approval ? (
                  // Draft Editor tích hợp: textarea sửa trực tiếp — PATCH
                  // /draft/content khi Save (hash mới → approval stale).
                  <Textarea
                    id="draft-content-editor"
                    name="draftContent"
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      setDirty(true);
                    }}
                    className="min-h-[480px] resize-y rounded-none border-0 bg-transparent p-7 text-[15px] leading-7 shadow-none focus-visible:ring-0 sm:p-10"
                    aria-label={t("draftEditor.contentAria")}
                  />
                ) : (
                  <article className="space-y-4 p-7 sm:p-10">
                    <div className="text-center">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                        {t("reviewExport.literatureReview")}
                      </p>
                    </div>
                    {content.trim() ? (
                      <Tooltip.Provider>
                        {renderDraftBlocks(content, renderMarker)}
                      </Tooltip.Provider>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t("reviewExport.emptyDraft")}
                      </p>
                    )}
                  </article>
                )}
                <div className="flex items-center justify-between border-t bg-muted/60 px-6 py-3 text-xs text-muted-foreground">
                  <span>
                    {t("reviewExport.contentHash", {
                      hash: draft.content_hash.slice(0, 16),
                      version: draft.corpus_version,
                    })}
                  </span>
                  <span>APA 7</span>
                </div>
              </Card>
            )}
          </div>
        </main>

        {(source || selectedClaim) && (
          <EvidencePanel
            key={selectedIndex ?? "claim-" + selectedClaim?.id}
            onClose={closeInspector}
          >
            <div className="mb-4 flex items-center gap-2 pr-8">
              <div className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">
                  {t("reviewExport.evidenceDetails")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedClaim
                    ? t("reviewExport.claim", { id: selectedClaim.id })
                    : null}
                </p>
              </div>
            </div>

            {source && (
              <div className="mb-4 break-words text-sm">
                <h3 className="font-semibold">
                  <span className="text-primary">[P{source.index}]</span>{" "}
                  {source.title || t("reviewExport.missingCitation")}
                </h3>
                {source.paper && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[
                      source.paper.authors?.join(", "),
                      source.paper.venue,
                      source.paper.year,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {sourceUrl && (
                  <a
                    className="mt-2 inline-block text-primary underline"
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("reviewExport.viewSource")}
                  </a>
                )}
                {!evidence.length && source.paper?.abstract && (
                  <p className="mt-3 text-xs leading-5">
                    <strong>{t("paperDetails.abstract")}</strong>{" "}
                    {source.paper.abstract}
                  </p>
                )}
              </div>
            )}
            {selectedClaim && (
              <Card className="border-border p-4 shadow-none">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("reviewExport.claimReview")}
                  </p>
                  <span
                    className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                      STATUS_STYLES[selectedClaim.support_status]
                    }`}
                  >
                    {t(CLAIM_STATUS_KEYS[selectedClaim.status])}
                  </span>
                </div>
                <Textarea
                  id="claim-text-editor"
                  name="claimText"
                  className="mt-3 min-h-24 text-sm"
                  value={selectedClaim.claim_text}
                  onChange={(event) =>
                    setSelectedClaim({
                      ...selectedClaim,
                      claim_text: event.target.value,
                    })
                  }
                  aria-label={t("reviewExport.editClaim")}
                  disabled={busy || Boolean(approval)}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => void saveClaimEdit()}
                    disabled={
                      busy ||
                      Boolean(approval) ||
                      !selectedClaim.claim_text.trim()
                    }
                  >
                    {t("reviewExport.saveClaim")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void verifyClaims()}
                    disabled={busy || Boolean(approval)}
                  >
                    {t("reviewExport.verifyClaims")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void removeClaim()}
                    disabled={busy || Boolean(approval)}
                  >
                    {t("reviewExport.removeClaim")}
                  </Button>
                </div>
                {evidence.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {t("reviewExport.evidencePassage")}
                    </p>
                    {evidence.map((snippet, i) => (
                      <p
                        key={i}
                        className="mt-2 border-l-2 border-success/60 pl-3 text-xs italic leading-5 text-muted-foreground"
                      >
                        “{snippet}”
                      </p>
                    ))}
                  </div>
                )}
                {evidence.length === 0 && (
                  <p className="mt-4 rounded-md border border-warning/30 bg-warning-soft p-3 text-xs text-warning-soft-foreground">
                    {t("summaries.noSupportingPassage")}
                  </p>
                )}
                {selectedClaim.paper_ids.length > 0 && (
                  <dl className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">
                        {t("reviewExport.sources")}
                      </dt>
                      <dd className="flex min-w-0 flex-col items-end gap-1 pl-2 text-right text-primary">
                        {selectedClaim.paper_ids.map((id) => {
                          const paper = corpusPapers.find(
                            (item) => item.paper_id === id,
                          );
                          const url =
                            paper?.best_pdf_url || paper?.openalex_url;
                          return url ? (
                            <a
                              key={id}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="max-w-52 break-words text-right underline underline-offset-2"
                              title={paper?.title}
                            >
                              {paper?.title || id} · mở nguồn
                            </a>
                          ) : (
                            <span
                              className="max-w-full break-words"
                              key={id}
                              title={paper?.title}
                            >
                              {paper?.title || id} · chưa có liên kết nguồn
                            </span>
                          );
                        })}
                      </dd>
                    </div>
                  </dl>
                )}
                {selectedClaim.support_status === "unsupported" && (
                  <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive-soft p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-destructive-soft-foreground">
                      <X className="size-3.5" />{" "}
                      {t("reviewExport.unsupportedTitle")}
                    </div>
                    <p className="mt-1 text-[11px] text-destructive-soft-foreground">
                      {t("reviewExport.unsupportedNote")}
                    </p>
                  </div>
                )}
              </Card>
            )}
          </EvidencePanel>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-card px-5 py-3">
        {draft && claims.length > 0 && !canExport && (
          <p
            role="status"
            className="w-full rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground"
          >
            {unsupported.length > 0
              ? t("reviewExport.resolveToExport")
              : t("reviewExport.approveToExport")}
          </p>
        )}
        {draft && (
          <div className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">
            <FileText className="size-4" />{" "}
            {t("reviewExport.hashOnly", {
              hash: draft.content_hash.slice(0, 16),
            })}
          </div>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={handleApprove}
          disabled={
            busy || !draft?.draft_id || !claims.length || unsupported.length > 0
          }
          title={
            unsupported.length > 0
              ? t("reviewExport.blockedTitle")
              : t("reviewExport.approveTitle")
          }
        >
          <Check className="size-4" />
          {approval && !unsupported.length
            ? t("reviewExport.approvedWithId", { id: approval.approval_id })
            : t("reviewExport.approveButton")}
        </Button>
        <select
          aria-label={t("search.referenceFormat")}
          title={t("search.referenceFormat")}
          className="h-10 rounded-lg border border-input bg-card px-2 text-sm text-foreground"
          value={referenceFormat}
          disabled={busy}
          onChange={(event) =>
            setReferenceFormat(event.target.value as ReferenceFormat)
          }
        >
          <option value="apa">APA 7</option>
          <option value="ieee">IEEE</option>
          <option value="bibtex">BibTeX</option>
        </select>
        <LucianExportButton
          state={exportState}
          disabled={busy || !canExport}
          label={t("reviewExport.exportDocx")}
          runningLabel={t("reviewExport.exportingDocx")}
          doneLabel={t("reviewExport.exportDone")}
          onClick={() => void handleExport()}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !sessionId}
          onClick={() => void downloadBibliography("bibtex")}
        >
          {t("reviewExport.exportBibtex")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !sessionId}
          onClick={() => void downloadBibliography("ris")}
        >
          {t("reviewExport.exportRis")}
        </Button>
      </div>
    </div>
  );
}
