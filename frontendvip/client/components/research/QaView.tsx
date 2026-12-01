/**
 * QaView — gộp Evidence RAG + Assistant thành 1 tab "Hỏi đáp" (audit UI 01/12:
 * cả hai đều là Q&A trên cùng Confirmed Corpus — RAG trích nguyên văn có
 * citation bắt buộc, Agent tổng hợp multi-turn. User không cần biết khác cơ chế).
 *
 * Mode là LOCAL STATE — KHÔNG đụng workspace.view: Tabs của ResearchChat có
 * value="qa" duy nhất; nếu setView("evidence"/"chat") thì Tabs không còn
 * TabsContent khớp → màn hình trống (bug phát hiện trong audit logic 01/12).
 * Mode giữ khi navigate đi/quay lại miễn workspace không unmount.
 */
import { ListTree, MessageSquareText } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

import { useTranslation } from "@/i18n";

import { ChatView } from "./ChatView";
import { EvidenceRag } from "./EvidenceRag";
import type { ReviewTools } from "./use-review-tools";
import type { ResearchWorkspace } from "./use-research-workspace";

type QaMode = "evidence" | "chat";

interface QaViewProps {
  workspace: ResearchWorkspace;
  sessionTopic: string;
  review: ReviewTools;
  selectedPapers: ResearchWorkspace["selectedPapers"];
  onSelectPaper: (id: string) => void;
}

export function QaView({
  workspace,
  sessionTopic,
  review,
  selectedPapers,
  onSelectPaper,
}: QaViewProps) {
  const { t } = useTranslation();
  // Mặc định "evidence" (Trích dẫn gốc) — theo quy trình PRD: hỏi đáp dựa
  // evidence trước, tổng hợp agent sau. User đổi mode thì giữ lựa chọn.
  const [mode, setMode] = useState<QaMode>("evidence");

  const modes: { value: QaMode; labelKey: string; icon: typeof ListTree }[] = [
    { value: "evidence", labelKey: "qa.corpusMode", icon: ListTree },
    { value: "chat", labelKey: "qa.assistantMode", icon: MessageSquareText },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-5 py-2">
        <div
          role="tablist"
          aria-label={t("qa.modeAria")}
          className="flex gap-1 rounded-lg bg-muted p-1"
        >
          {modes.map(({ value, labelKey, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                mode === value
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {t(labelKey)}
            </button>
          ))}
        </div>
      </div>

      {mode === "evidence" ? (
        <EvidenceRag
          review={review}
          sessionTopic={sessionTopic}
          selectedPapers={selectedPapers}
          onSelectPaper={onSelectPaper}
        />
      ) : (
        <ChatView
          workspace={workspace}
          sessionTopic={sessionTopic}
          onSelectPaper={onSelectPaper}
        />
      )}
    </div>
  );
}
