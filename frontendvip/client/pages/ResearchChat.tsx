// Lucian UX/UI Prompt #031 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#031
// Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039
import {
  ArrowUp,
  BookOpenText,
  LibraryBig,
  Lightbulb,
  ListChecks,
  PanelLeft,
  Quote,
  Search,
  Table2,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { AcademicSearch } from "@/components/research/AcademicSearch";
import { EvidenceSheet } from "@/components/research/EvidenceSheet";
import { GapInvestigation } from "@/components/research/GapInvestigation";
import { PaperDetailsPanel } from "@/components/research/PaperDetailsPanel";
import { PdfViewerModal } from "@/components/research/PdfViewerModal";
import { CompareView } from "@/components/research/CompareView";
import { GuidedTour } from "@/components/GuidedTour";
import { useAuth } from "@/lib/auth";
import { readTour, saveTour } from "@/lib/onboarding";
import { QaView } from "@/components/research/QaView";
import { ResearchToolsPanel } from "@/components/research/ResearchToolsPanel";
import { SmartScreening } from "@/components/research/SmartScreening";
import type { Paper } from "@/lib/research-papers";
import {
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
import "./workspace-pages.css";
import { useSessions, type LiveSession } from "@/lib/use-api";

const TAB_CONTENT_CLASS =
  "mt-0 flex min-h-0 flex-1 flex-col focus-visible:outline-hidden";
const WORKFLOW_STEPS: WorkspaceView[] = [
  "search",
  "screening",
  "compare",
  "qa",
  "gaps",
];

interface SessionRouteState {
  session?: LiveSession;
}

export default function ResearchChat() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { sessions, loading, updateSessionTopic } = useSessions();
  const requestedId = searchParams.get("session");

  if (loading) {
    return (
      <div className="workspace-backdrop flex h-full items-center justify-center text-sm text-muted-foreground">
        {t("researchChat.loadingSessions")}
      </div>
    );
  }

  const session: LiveSession | undefined =
    sessions.find((item) => item.id === requestedId) ?? sessions[0];

  if (!session) {
    return (
      <div className="workspace-backdrop flex h-full items-center justify-center p-6">
        <div className="workspace-empty rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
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
      onTopicUpdated={(topic) => updateSessionTopic(session.id, topic)}
    />
  );
}

interface ResearchWorkspaceProps {
  session: LiveSession;
  sessionOptions: LiveSession[];
  onSessionChange: (id: string) => void;
  onTopicUpdated: (topic: string) => void;
}

function ResearchWorkspace({
  session,
  sessionOptions,
  onSessionChange,
  onTopicUpdated,
}: ResearchWorkspaceProps) {
  const { t } = useTranslation();
  const workspace = useResearchWorkspace(session.id, onTopicUpdated);
  const { user } = useAuth();
  const userId = user?.user_id ?? "";
  const [tour, setTour] = useState(() => readTour(userId, session.id));
  const confirmedCorpus = workspace.corpusPapers;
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
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabPillRef = useRef<HTMLSpanElement>(null);
  const lastWheelStepAt = useRef(0);
  const wheelDelta = useRef(0);
  const lastWheelEventAt = useRef(0);
  const [isToolsSheetOpen, setIsToolsSheetOpen] = useState(false);
  const [isDetailsSheetOpen, setIsDetailsSheetOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const update = () => setShowBackToTop(window.scrollY > 320);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [workspace.view, session.id]);

  useEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }
      const direction = Math.sign(event.deltaY);
      if (!direction) return;
      // The step selector owns vertical wheel input, including at its ends.
      event.preventDefault();
      const multiplier =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? window.innerHeight
            : 1;
      const delta = event.deltaY * multiplier;
      const currentIndex = WORKFLOW_STEPS.indexOf(workspace.view);
      const nextIndex = currentIndex + direction;
      if (nextIndex < 0 || nextIndex >= WORKFLOW_STEPS.length) {
        wheelDelta.current = 0;
        return;
      }

      const now = performance.now();
      if (now - lastWheelEventAt.current > 250) wheelDelta.current = 0;
      lastWheelEventAt.current = now;
      wheelDelta.current += delta;
      if (
        Math.abs(wheelDelta.current) < 36 ||
        now - lastWheelStepAt.current < 400
      ) {
        return;
      }
      wheelDelta.current = 0;
      lastWheelStepAt.current = now;
      workspace.setView(WORKFLOW_STEPS[nextIndex]);
    };
    list.addEventListener("wheel", onWheel, { passive: false });
    return () => list.removeEventListener("wheel", onWheel);
  }, [workspace.view, workspace.setView]);

  useEffect(() => {
    const list = tabListRef.current;
    const active = list?.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    if (!list || !active) return;
    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    list.scrollBy({
      left:
        activeRect.left +
        activeRect.width / 2 -
        (listRect.left + listRect.width / 2),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [workspace.view]);

  useLayoutEffect(() => {
    const list = tabListRef.current;
    const pill = tabPillRef.current;
    if (!list || !pill) return;
    const updatePill = () => {
      const active = list.querySelector<HTMLElement>(
        '[role="tab"][data-state="active"]',
      );
      if (!active) return;
      pill.style.setProperty("--x", `${active.offsetLeft}px`);
      pill.style.setProperty("--w", `${active.offsetWidth}px`);
      pill.dataset.ready = "true";
    };
    updatePill();
    const observer = new ResizeObserver(updatePill);
    observer.observe(list);
    const active = list.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    if (active) observer.observe(active);
    return () => observer.disconnect();
  }, [workspace.view, t]);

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
    setIsDetailsSheetOpen(true);
  };

  // PDF preview (yêu cầu PDF 29/11): lazy — iframe chỉ mount khi modal mở.
  const [previewPaper, setPreviewPaper] = useState<Paper | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const handlePreviewPdf = (paper: Paper) => {
    setPreviewPaper(paper);
    setPreviewOpen(true);
  };

  return (
    <div className="research-workspace ux flex min-h-[calc(100dvh-4rem)] w-full">
      {tour !== null && (
        <GuidedTour
          step={tour}
          onChange={(step) => {
            saveTour(userId, step, session.id);
            setTour(step);
          }}
        />
      )}
      <Tabs
        value={workspace.view}
        onValueChange={(value) => workspace.setView(value as WorkspaceView)}
        className="research-center flex min-w-0 flex-1 flex-col bg-card"
      >
        <header className="research-header flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-border px-4 py-3 sm:px-6">
          <span
            className="research-header-mark hidden shrink-0 place-items-center sm:grid"
            aria-hidden="true"
          >
            <LibraryBig className="size-5" />
          </span>
          <div className="min-w-0 flex-[1_1_22rem]">
            <h1 className="sr-only">{t("nav.researchChat")}</h1>
            <div className="min-w-0">
              <span className="mb-1 block text-sm font-semibold text-foreground">
                {t("researchChat.researchSession")}
              </span>
              <Select value={session.id} onValueChange={onSessionChange}>
                <SelectTrigger
                  aria-label={t("researchChat.researchSession")}
                  className="research-session-trigger u031-btn h-11 min-h-11 w-full min-w-0 px-3 text-left text-sm font-semibold [&>span]:truncate"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="research-select-menu max-w-[min(90vw,40rem)] rounded-2xl p-1">
                  {sessionOptions.map((option) => (
                    <SelectItem
                      key={option.id}
                      value={option.id}
                      className="research-select-item min-h-11 whitespace-normal rounded-xl py-2.5 pr-3 leading-snug"
                    >
                      {option.topic}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div
            className="research-header-stats hidden shrink-0 items-center gap-4 xl:flex"
            aria-label={t("researchChat.progressLabel")}
          >
            <div>
              <strong>{workspace.collectedPapers.length}</strong>
              <span>{t("researchChat.collectedPapers")}</span>
            </div>
            <div>
              <strong>{confirmedCorpus.length}</strong>
              <span>{t("researchChat.confirmedPapers")}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-10 min-w-10 rounded-lg px-3"
              onClick={() => setIsToolsSheetOpen(true)}
              aria-label={t("researchChat.researchTools")}
            >
              <PanelLeft className="size-4" />
              <span className="hidden xl:inline">
                {t("researchChat.researchTools")}
              </span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-10 min-w-10 rounded-lg px-3"
              onClick={() => setIsDetailsSheetOpen(true)}
              disabled={!workspace.activePaper}
              aria-label={t("researchChat.paperDetails")}
            >
              <BookOpenText className="size-4" />
              <span className="hidden xl:inline">
                {t("researchChat.paperDetails")}
              </span>
            </Button>
          </div>
        </header>

        <div className="research-navigation shrink-0 border-b border-border px-3 py-2 sm:px-6">
          {/* Thứ tự tab theo quy trình PRD: Search → Screening → Summary →
              Hỏi đáp (RAG + Assistant gộp) → Matrix. Audit UI 01/12: Evidence
              RAG và Assistant đều là Q&A trên cùng corpus → 1 tab + mode toggle. */}
          <TabsList
            id="research-workflow"
            ref={tabListRef}
            aria-label={t("researchChat.progressLabel")}
            className="ux u039 u039-tabs research-tabs flex h-auto w-full flex-nowrap justify-start gap-1 bg-muted"
          >
            <span ref={tabPillRef} className="u039-pill" aria-hidden="true" />
            <TabsTrigger value="search" className="u039-tab gap-2">
              <Search className="size-4" />
              {t("researchChat.searchTab")}
            </TabsTrigger>
            <TabsTrigger value="screening" className="u039-tab gap-2">
              <ListChecks className="size-4" />
              {t("researchChat.screeningTab")}
              {pendingCount > 0 && (
                <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">
                  {pendingCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="compare" className="u039-tab gap-2">
              <Table2 className="size-4" />
              {t("researchChat.compareTab")}
            </TabsTrigger>
            <TabsTrigger value="qa" className="u039-tab gap-2">
              <Quote className="size-4" />
              {t("researchChat.qaTab")}
            </TabsTrigger>
            <TabsTrigger value="gaps" className="u039-tab gap-2">
              <Lightbulb className="size-4" />
              {t("gaps.tab")}
            </TabsTrigger>
          </TabsList>
          <p
            className="research-nav-caption flex items-center gap-2 px-1 pt-2 text-xs text-muted-foreground"
            role="status"
          >
            <span className="shrink-0 font-semibold text-primary">
              {t("researchChat.progressStep", {
                step: WORKFLOW_STEPS.indexOf(workspace.view) + 1,
              })}
            </span>
            <span className="hidden truncate sm:inline">
              {workspace.view === "gaps"
                ? t("gaps.description")
                : t(`researchChat.${workspace.view}Description`)}
            </span>
          </p>
        </div>

        <TabsContent value="qa" className={TAB_CONTENT_CLASS}>
          <QaView
            workspace={workspace}
            sessionTopic={session.topic}
            onSelectPaper={handleSelectPaper}
          />
        </TabsContent>
        <TabsContent value="gaps" className={TAB_CONTENT_CLASS}>
          <GapInvestigation sessionId={session.id} />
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

      {showBackToTop && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={`fixed right-4 z-40 min-h-11 gap-2 rounded-full px-4 shadow-elevated sm:right-6 ${workspace.view === "qa" ? "bottom-28" : "bottom-5"}`}
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "auto"
                : "smooth",
            })
          }
        >
          <ArrowUp className="size-4" aria-hidden="true" />
          {t("common.backToTop")}
        </Button>
      )}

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
          <SheetTitle className="border-b border-border px-5 py-4 pr-14 text-sm font-semibold">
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
          <SheetTitle className="border-b border-border px-5 py-4 pr-14 text-sm font-semibold">
            {t("researchChat.paperDetails")}
          </SheetTitle>
          <PaperDetailsPanel workspace={workspace} sessionId={session.id} />
        </SheetContent>
      </Sheet>

      <EvidenceSheet review={review} papers={workspace.collectedPapers} />
    </div>
  );
}
