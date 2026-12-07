/**
 * CompareView — gộp Paper Summaries + Comparison Matrix thành 1 tab
 * "So sánh & Tóm tắt" (feedback 02/12: Matrix đọc data từ Summaries — mở tab
 * Matrix khi chưa generate summary = bảng rỗng, user phải tự hiểu quay lại
 * tab Summary. Gộp + NỐI DỮ LIỆU: cell rỗng có nút trigger generate ngay).
 *
 * Layout: trái = danh sách paper trong corpus (chọn + generate từng bài),
 * phải = Matrix. Generate xong cell tự đầy (cùng review state).
 */
import {
  Columns3,
  FileText,
  ListChecks,
  Loader2,
  Maximize2,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";

import { ComparisonMatrix } from "./ComparisonMatrix";
import { PaperSummaries } from "./PaperSummaries";
import type { ReviewTools } from "./use-review-tools";
import type { Paper } from "@/lib/research-papers";
import { cn } from "@/lib/utils";

interface CompareViewProps {
  review: ReviewTools;
  papers: Paper[];
  sessionId: string;
  onGoToSearch: () => void;
}

export function CompareView({
  review,
  papers,
  sessionId,
  onGoToSearch,
}: CompareViewProps) {
  const { t } = useTranslation();
  // Panel trái/dải phải trên màn hình rộng; stack dọc trên màn hẹp.
  const [focusPanel, setFocusPanel] = useState<"summaries" | "matrix">(
    "summaries",
  );
  // Phóng to (feedback 05/12): panel nhỏ quá trên màn hình thường — mở modal
  // gần full-screen hiển thị lại CÙNG component (cùng review state, edit/approve
  // trong modal vẫn sync với view thường vì cùng 1 nguồn state).
  const [expanded, setExpanded] = useState<"summaries" | "matrix" | null>(null);

  const summariesCount = Object.keys(review.summaries).length;
  const missing = papers.length - summariesCount;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Thanh trạng thái dữ liệu: N bài trong corpus, M chưa có tóm tắt */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-2">
        <p className="text-xs text-muted-foreground">
          {t("compare.status", {
            total: papers.length,
            ready: summariesCount,
          })}
          {missing > 0 && (
            <span className="ml-1 text-warning">
              ({t("compare.missing", { count: missing })})
            </span>
          )}
        </p>
        {/* Toggle panel trên màn hẹp + nút phóng to (feedback 05/12) */}
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-muted p-1 md:hidden">
            {(
              [
                {
                  value: "summaries",
                  labelKey: "compare.summariesTab",
                  icon: FileText,
                },
                {
                  value: "matrix",
                  labelKey: "compare.matrixTab",
                  icon: Columns3,
                },
              ] as const
            ).map(({ value, labelKey, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={focusPanel === value}
                onClick={() => setFocusPanel(value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  focusPanel === value
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {t(labelKey)}
              </button>
            ))}
          </div>
          {/* Nút phóng to panel đang hiển thị (màn rộng: panel trái/phải;
              màn hẹp: panel theo toggle) */}
          <Button
            variant="ghost"
            size="sm"
            aria-label={t(
              focusPanel === "summaries"
                ? "compare.expandSummaries"
                : "compare.expandMatrix",
            )}
            onClick={() => setExpanded(focusPanel)}
          >
            <Maximize2 className="size-4" />
            <span className="sr-only">
              {t(
                focusPanel === "summaries"
                  ? "compare.expandSummaries"
                  : "compare.expandMatrix",
              )}
            </span>
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Trái: Summaries — sidebar hẹp (feedback 02/12: Matrix cần rộng —
            bảng nhiều cột min-w-max nhốt 50% là chật) */}
        <div
          className={cn(
            "w-full shrink-0 @container md:w-[340px] md:border-r md:border-border lg:w-[380px]",
            focusPanel === "matrix" && "hidden md:block",
          )}
        >
          <PaperSummaries
            review={review}
            sessionId={sessionId}
            papers={papers}
            onGoToSearch={onGoToSearch}
          />
        </div>

        {/* Phải: Matrix — chiếm phần rộng còn lại, cell tự nở theo nội dung */}
        <div
          className={cn(
            "min-w-0 flex-1 overflow-x-auto",
            focusPanel === "summaries" && "hidden md:block",
          )}
        >
          <ComparisonMatrix
            review={review}
            papers={papers}
            onGoToSearch={onGoToSearch}
          />
        </div>
      </div>

      {/* Modal phóng to (feedback 05/12): hiển thị lại CÙNG component gần
          full-screen — cùng review state nên edit/approve/generate trong modal
          vẫn sync với view thường. Màn nhỏ modal chiếm hết viewport. */}
      <Dialog
        open={expanded !== null}
        onOpenChange={(open) => !open && setExpanded(null)}
      >
        <DialogContent className="flex h-[95dvh] w-[95vw] max-w-[95vw] flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
          <DialogHeader className="shrink-0 border-b border-border px-5 py-3">
            <DialogTitle className="text-base">
              {t(
                expanded === "matrix"
                  ? "matrix.expandedTitle"
                  : "summaries.expandedTitle",
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t(
                expanded === "matrix"
                  ? "compare.expandMatrix"
                  : "compare.expandSummaries",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto">
            {expanded === "matrix" ? (
              <ComparisonMatrix
                review={review}
                papers={papers}
                onGoToSearch={onGoToSearch}
              />
            ) : (
              <PaperSummaries
                review={review}
                sessionId={sessionId}
                papers={papers}
                onGoToSearch={onGoToSearch}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
