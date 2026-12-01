/**
 * PdfViewerModal — xem trước PDF bài báo (yêu cầu PDF 29/11).
 *
 * Nguyên tắc:
 * - LAZY: iframe chỉ mount khi modal mở (không tải trước PDF trong danh sách).
 * - Nguồn PDF là pass-through từ OpenAlex best_oa_location — không tự tạo URL.
 * - Lỗi/timeout: iframe onError không đáng tin (trình duyệt nuốt lỗi cross-origin)
 *   → dùng timeout + nút "Mở nguồn bên ngoài" luôn hiển thị làm escape hatch.
 * - Không cache phức tạp: đóng modal unmount iframe — trình duyệt tự cache HTTP.
 */
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import { ExternalLink, FileText, Loader2 } from "lucide-react";

import type { Paper } from "@/lib/research-papers";

// Timeout đánh dấu PDF "không phản hồi" — user vẫn có thể đợi hoặc mở ngoài.
const PDF_LOAD_TIMEOUT_MS = 20_000;

export function PdfViewerModal({
  paper,
  open,
  onOpenChange,
}: {
  paper: Paper | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset state mỗi lần mở; timeout nếu iframe không fire load trong 20s.
  // BUG 29/11 (2 lớp): (a) timer không clear khi onLoad fire → PDF hiển thị
  // xong 20s sau vẫn hiện overlay lỗi; (b) thời điểm set loading=false phải
  // hủy timeout — nếu không "PDF did not respond" hiện sau khi PDF ĐÃ XEM
  // được. Fix: timeoutRef — onLoad clear timeout + loading.
  useEffect(() => {
    if (!open || !paper?.bestPdfUrl) return;
    setLoading(true);
    setTimedOut(false);
    timeoutRef.current = setTimeout(
      () => setTimedOut(true),
      PDF_LOAD_TIMEOUT_MS,
    );
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [open, paper?.bestPdfUrl]);

  const handleIframeLoad = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setLoading(false);
  };

  if (!paper) return null;
  const hasPdf = Boolean(paper.bestPdfUrl);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] max-w-5xl flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle className="line-clamp-1 pr-8 text-base">
            {paper.title}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {paper.venue} · {paper.year}
            {paper.doi ? ` · DOI: ${paper.doi}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
          <span className="text-xs text-muted-foreground">
            {t("pdfViewer.sourceNote")}
          </span>
          <div className="flex gap-2">
            {paper.doi && (
              <a
                href={
                  paper.doi.startsWith("http")
                    ? paper.doi
                    : `https://doi.org/${paper.doi}`
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="ghost" size="sm">
                  <ExternalLink className="size-4" /> DOI
                </Button>
              </a>
            )}
            {paper.landingPageUrl && (
              <a
                href={paper.landingPageUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="ghost" size="sm">
                  <ExternalLink className="size-4" />{" "}
                  {t("pdfViewer.openExternal")}
                </Button>
              </a>
            )}
          </div>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-muted">
          {!hasPdf ? (
            // Không có PDF — chỉ metadata + liên kết (không hiển thị PDF giả)
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <FileText className="size-10 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">
                {t("pdfViewer.noPdfTitle")}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {t("pdfViewer.noPdfHint")}
              </p>
              {paper.landingPageUrl && (
                <a
                  href={paper.landingPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="outline" size="sm">
                    <ExternalLink className="size-4" />{" "}
                    {t("pdfViewer.openExternal")}
                  </Button>
                </a>
              )}
            </div>
          ) : (
            <>
              {/* Lazy iframe — mount NGAY khi mở (onLoad chỉ fire khi iframe
                  tồn tại trong DOM; render branch loading che iframe là deadlock
                  — bug 29/11: 'PDF did not respond' luôn hiện vì iframe chưa
                  bao giờ được render). Overlay spinner đè lên iframe. */}
              <iframe
                src={paper.bestPdfUrl}
                title={`PDF: ${paper.title}`}
                className="h-full w-full"
                onLoad={handleIframeLoad}
              />
              {loading && !timedOut && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-8 text-center">
                  <Loader2 className="size-8 animate-spin text-primary motion-reduce:animate-none" />
                  <p className="text-sm text-muted-foreground">
                    {t("pdfViewer.loading")}
                  </p>
                  <a
                    href={paper.bestPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary underline"
                  >
                    {t("pdfViewer.openExternal")}
                  </a>
                </div>
              )}
              {timedOut && !loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/95 p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {t("pdfViewer.timeoutTitle")}
                  </p>
                  <p className="max-w-md text-sm text-muted-foreground">
                    {t("pdfViewer.timeoutHint")}
                  </p>
                  <a
                    href={paper.bestPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="outline" size="sm">
                      <ExternalLink className="size-4" />{" "}
                      {t("pdfViewer.openExternal")}
                    </Button>
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
