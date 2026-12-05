import {
  BookOpenText,
  FileText,
  ListChecks,
  PanelLeft,
  Quote,
  Search,
  Table2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { AcademicSearch } from "@/components/research/AcademicSearch";
import { CollapsiblePanel } from "@/components/research/CollapsiblePanel";
import { EvidenceSheet } from "@/components/research/EvidenceSheet";
import { PaperDetailsPanel } from "@/components/research/PaperDetailsPanel";
import { PdfViewerModal } from "@/components/research/PdfViewerModal";
import { CompareView } from "@/components/research/CompareView";
import { QaView } from "@/components/research/QaView";
import { ResearchToolsPanel } from "@/components/research/ResearchToolsPanel";
import { SmartScreening } from "@/components/research/SmartScreening";
import type { Paper } from "@/lib/research-papers";
import {
  useMediaQuery,
  useResearchWorkspace,
  type WorkspaceView,
} from "@/components/research/use-research-workspace";
import { useReviewTools } from "@/components/research/use-review-tools";
import { useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSessions, type LiveSession } from "@/lib/use-api";

const TAB_CONTENT_CLASS =
  "mt-0 flex min-h-0 flex-1 flex-col focus-visible:outline-hidden";

interface SessionRouteState {
  session?: LiveSession;
}

export default function ResearchChat() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { sessions, loading } = useSessions();
  const requestedId = searchParams.get("session");

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {t("researchChat.loadingSessions")}
      </div>
    );
  }

  const session: LiveSession | undefined =
    sessions.find((item) => item.id === requestedId) ?? sessions[0];

  if (!session) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t("researchChat.noSession")}
        </div>
      </div>
    );
  }

  return (
    <ResearchWorkspace
      key={session.id}
      session={session}
      sessionOptions={sessions}
      onSessionChange={(id) => setSearchParams({ session: id })}
    />
  );
}

interface ResearchWorkspaceProps {
  session: LiveSession;
  sessionOptions: LiveSession[];
  onSessionChange: (id: string) => void;
}

function ResearchWorkspace({
  session,
  sessionOptions,
  onSessionChange,
}: ResearchWorkspaceProps) {
  const { t } = useTranslation();
  const workspace = useResearchWorkspace(session.id);
  const confirmedCorpus = workspace.collectedPapers.filter(
    (paper) => workspace.decisions[paper.id] === "include",
  );
  const review = useReviewTools(
    confirmedCorpus,
    workspace.selectedPapers.filter((paper) =>
      confirmedCorpus.some((confirmed) => confirmed.id === paper.id),
    ),
    session.id,
    // PRD flow: Confirmed Corpus → Summary/Matrix (user report 05/12): panel
    // summary chỉ tính paper trên corpus — paper chỉ xem ở bước trước không
    // còn fallback hiển thị nhầm, nút Sinh tóm tắt không bấm được bài ngoài corpus.
    workspace.corpusPapers,
  );
  const isDetailsInline = useMediaQuery("(min-width: 1536px)");
  const [isToolsOpen, setIsToolsOpen] = useState(true);
  const [isDetailsOpen, setIsDetailsOpen] = useState(true);
  const [isToolsSheetOpen, setIsToolsSheetOpen] = useState(false);
  const [isDetailsSheetOpen, setIsDetailsSheetOpen] = useState(false);

  // Prefill search từ research question (feedback 01/12 — bỏ form New Session):
  // session vừa tạo (URL ?new=1) → điền question vào ô search khi form còn
  // trống. CHỈ một chiều — user đã gõ query thì không đè. Xóa param sau áp
  // để F5 không prefill lại (user muốn query khác thì được).
  // Session trống có topic = placeholder text (sessionsTable.newSession-
  // PlaceholderQuestion) → KHÔNG prefill text đó vào ô search (feedback 01/12:
  // user thấy "New research question —..." trong ô). Bỏ trống, để placeholder
  // UI của ô search hướng dẫn. Session có question thật → prefill.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    const next = new URLSearchParams(searchParams);
    next.delete("new");
    setSearchParams(next, { replace: true });
    if (!session.topic) return;
    const placeholderText = t("sessionsTable.newSessionPlaceholderQuestion");
    if (session.topic === placeholderText) return; // session trống — không prefill
    if (workspace.searchForm.query.trim() !== "") return; // user đã gõ → giữ
    workspace.setSearchForm({ ...workspace.searchForm, query: session.topic });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // chạy 1 lần khi mount workspace của session này

  const pendingCount = workspace.collectedPapers.filter(
    (paper) => !workspace.decisions[paper.id],
  ).length;

  const handleSelectPaper = (id: string) => {
    workspace.selectPaper(id);
    if (isDetailsInline) {
      setIsDetailsOpen(true);
    } else {
      setIsDetailsSheetOpen(true);
    }
  };

  // PDF preview (yêu cầu PDF 29/11): lazy — iframe chỉ mount khi modal mở.
  const [previewPaper, setPreviewPaper] = useState<Paper | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const handlePreviewPdf = (paper: Paper) => {
    setPreviewPaper(paper);
    setPreviewOpen(true);
  };

  return (
    <div className="flex h-full min-h-0 w-full">
      <CollapsiblePanel
        side="left"
        title={t("researchChat.researchTools")}
        open={isToolsOpen}
        onOpenChange={setIsToolsOpen}
        className="hidden xl:flex"
      >
        <ResearchToolsPanel
          workspace={workspace}
          onSelectPaper={handleSelectPaper}
          sessionId={session.id}
        />
      </CollapsiblePanel>

      <Tabs
        value={workspace.view}
        onValueChange={(value) => workspace.setView(value as WorkspaceView)}
        className="flex min-w-0 flex-1 flex-col bg-card"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="whitespace-nowrap text-xs font-medium text-muted-foreground">
              {t("researchChat.researchSession")}
            </p>
            <Select value={session.id} onValueChange={onSessionChange}>
              <SelectTrigger
                aria-label={t("researchChat.researchSession")}
                className="mt-0.5 h-8 w-full max-w-xl border-transparent bg-transparent px-2 text-sm font-semibold shadow-none hover:bg-accent focus:ring-0 [&>span]:truncate"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sessionOptions.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.topic}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="xl:hidden"
            onClick={() => setIsToolsSheetOpen(true)}
          >
            <PanelLeft className="size-4" />
            <span className="hidden sm:inline">
              {t("researchChat.researchTools")}
            </span>
            <span className="sr-only sm:hidden">
              {t("researchChat.toolsSr")}
            </span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="2xl:hidden"
            onClick={() => setIsDetailsSheetOpen(true)}
          >
            <BookOpenText className="size-4" />
            <span className="hidden md:inline">
              {t("researchChat.paperDetails")}
            </span>
            <span className="sr-only md:hidden">
              {t("researchChat.detailsSr")}
            </span>
          </Button>
        </header>

        <div className="shrink-0 border-b border-border px-5 py-2">
          {/* Thứ tự tab theo quy trình PRD: Search → Screening → Summary →
              Hỏi đáp (RAG + Assistant gộp) → Matrix. Audit UI 01/12: Evidence
              RAG và Assistant đều là Q&A trên cùng corpus → 1 tab + mode toggle. */}
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted">
            <TabsTrigger value="search" className="gap-2">
              <Search className="size-4" />
              {t("researchChat.searchTab")}
            </TabsTrigger>
            <TabsTrigger value="screening" className="gap-2">
              <ListChecks className="size-4" />
              {t("researchChat.screeningTab")}
              {pendingCount > 0 && (
                <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">
                  {pendingCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="compare" className="gap-2">
              <Table2 className="size-4" />
              {t("researchChat.compareTab")}
            </TabsTrigger>
            <TabsTrigger value="qa" className="gap-2">
              <Quote className="size-4" />
              {t("researchChat.qaTab")}
            </TabsTrigger>
          </TabsList>
          <div
            className="flex items-center gap-3 px-1 pt-2"
            aria-label={t("researchChat.progressLabel")}
          >
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {t("researchChat.progressStep", {
                step:
                  (["search", "screening", "compare", "qa"] as const).indexOf(
                    workspace.view,
                  ) + 1,
              })}
            </span>
            <div
              className="flex flex-1 gap-1"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={4}
              aria-valuenow={
                (["search", "screening", "compare", "qa"] as const).indexOf(
                  workspace.view,
                ) + 1
              }
            >
              {(["search", "screening", "compare", "qa"] as const).map(
                (step, index) => (
                  <span
                    key={step}
                    className={`h-1 flex-1 rounded-full ${index <= (["search", "screening", "compare", "qa"] as const).indexOf(workspace.view) ? "bg-primary" : "bg-muted"}`}
                  />
                ),
              )}
            </div>
          </div>
          <p
            className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground"
            role="status"
          >
            {t(`researchChat.${workspace.view}Description`)}
          </p>
        </div>

        <TabsContent value="qa" className={TAB_CONTENT_CLASS}>
          <QaView
            workspace={workspace}
            sessionTopic={session.topic}
            onSelectPaper={handleSelectPaper}
          />
        </TabsContent>
        <TabsContent value="search" className={TAB_CONTENT_CLASS}>
          <AcademicSearch
            workspace={workspace}
            sessionTopic={session.topic}
            onSelectPaper={handleSelectPaper}
            onPreviewPdf={handlePreviewPdf}
          />
        </TabsContent>
        <TabsContent value="screening" className={TAB_CONTENT_CLASS}>
          <SmartScreening
            workspace={workspace}
            sessionId={session.id}
            onSelectPaper={handleSelectPaper}
            onGoToSearch={() => workspace.setView("search")}
          />
        </TabsContent>
        <TabsContent value="compare" className={TAB_CONTENT_CLASS}>
          <CompareView
            review={review}
            sessionId={session.id}
            // PRD flow: Confirmed Corpus → Summary/Matrix — chỉ paper đã Include
            papers={confirmedCorpus}
            onGoToSearch={() => workspace.setView("search")}
          />
        </TabsContent>
      </Tabs>

      <CollapsiblePanel
        side="right"
        title={t("researchChat.paperDetails")}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        className="hidden 2xl:flex"
      >
        <PaperDetailsPanel workspace={workspace} sessionId={session.id} />
      </CollapsiblePanel>
      <PdfViewerModal
        paper={previewPaper}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />

      <Sheet open={isToolsSheetOpen} onOpenChange={setIsToolsSheetOpen}>
        <SheetContent
          side="left"
          className="w-80 overflow-y-auto p-0 sm:max-w-sm"
        >
          <SheetTitle className="sr-only">
            {t("researchChat.researchTools")}
          </SheetTitle>
          <ResearchToolsPanel
            workspace={workspace}
            onSelectPaper={(id) => {
              setIsToolsSheetOpen(false);
              handleSelectPaper(id);
            }}
            onNavigate={() => setIsToolsSheetOpen(false)}
            sessionId={session.id}
          />
        </SheetContent>
      </Sheet>

      <Sheet open={isDetailsSheetOpen} onOpenChange={setIsDetailsSheetOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto p-0 sm:max-w-md"
        >
          <SheetTitle className="sr-only">
            {t("researchChat.paperDetails")}
          </SheetTitle>
          <PaperDetailsPanel workspace={workspace} sessionId={session.id} />
        </SheetContent>
      </Sheet>

      <EvidenceSheet review={review} papers={workspace.collectedPapers} />
    </div>
  );
}
