import {
  AlertCircle,
  ListChecks,
  Search,
  Send,
  Sparkles,
  Table2,
  TriangleAlert,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import {
  getChatSuggestions,
  getPerspectiveQuestions,
} from "@/lib/research-suggestions";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import { normalizeInlineCitations } from "@/lib/chat-citations";
import { type ChatMessage } from "@/lib/research-papers";

import { MarkdownMessage } from "./MarkdownMessage";
import { getPaper, type ResearchWorkspace } from "./use-research-workspace";

interface ChatViewProps {
  workspace: ResearchWorkspace;
  sessionTopic: string;
  onSelectPaper: (id: string) => void;
}

function SourceList({
  citations,
  onSelectPaper,
}: {
  citations: string[];
  onSelectPaper: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="mt-5 border-t border-border pt-4">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("chat.sources")}
      </h4>
      <ol className="mt-3 space-y-2">
        {citations.map((paperId, index) => {
          const paper = getPaper(paperId);
          if (!paper) return null;
          return (
            <li key={paperId}>
              <button
                type="button"
                onClick={() => onSelectPaper(paperId)}
                className="group flex w-full gap-3 rounded-lg border border-border bg-muted/60 p-3 text-left transition-colors hover:border-primary/40 hover:bg-card"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-info-soft text-xs font-semibold text-info-soft-foreground ring-1 ring-inset ring-info/30">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                    {paper.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {paper.authors[0]}
                    {paper.authors.length > 1
                      ? ` ${t("evidenceRag.etAl")}`
                      : ""}{" "}
                    · {paper.year} · {paper.venue}
                  </span>
                  {paper.evidence[0] && (
                    <span className="mt-2 line-clamp-2 block border-l-2 border-primary/60 pl-2 text-xs italic leading-relaxed text-muted-foreground">
                      “{paper.evidence[0].quote}”
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function AssistantMessage({
  message,
  onSelectPaper,
  onRetry,
  onResume,
  isAnswering,
}: {
  message: ChatMessage;
  onSelectPaper: (id: string) => void;
  onRetry: (id: string) => void;
  onResume: (id: string, decision: "approve" | "reject") => void;
  isAnswering: boolean;
}) {
  const { t } = useTranslation();

  if (message.status === "loading") {
    return (
      <article
        aria-busy="true"
        className="rounded-xl border border-border bg-card p-5 shadow-card"
      >
        <p className="flex items-center gap-2 text-xs font-semibold text-primary">
          <Sparkles className="size-3.5" />
          {message.progressLabel || t("chat.waitingStatus")}
        </p>
        <div className="mt-4 space-y-2.5">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-4/6" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </article>
    );
  }

  if (message.status === "pending_approval") {
    // HITL: agent muốn chạy risky tool — user phải Approve/Reject (PRD Human-in-the-loop)
    return (
      <div
        role="alert"
        className="rounded-xl border border-warning/40 bg-warning-soft p-5 shadow-card"
      >
        <p className="flex items-center gap-2 text-xs font-semibold text-warning-soft-foreground">
          <TriangleAlert className="size-4" />
          {t("chat.approvalTitle")}
        </p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
          {message.content.replace("[CẦN PHÊ DUYỆT] ", "")}
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            size="sm"
            onClick={() => onResume(message.id, "approve")}
            disabled={isAnswering}
          >
            {t("chat.approve")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onResume(message.id, "reject")}
            disabled={isAnswering}
          >
            {t("chat.reject")}
          </Button>
        </div>
      </div>
    );
  }

  if (message.status === "error") {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive-soft p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex gap-3">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive-soft-foreground" />
          <div>
            <p className="text-sm font-semibold text-destructive-soft-foreground">
              {t("chat.errorTitle")}
            </p>
            <p className="mt-0.5 text-sm text-destructive-soft-foreground">
              {t("chat.errorDescription")}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onRetry(message.id)}
          disabled={isAnswering}
          className="shrink-0 bg-card"
        >
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  const {
    content: displayContent,
    citations: resolvedCitations,
  } = normalizeInlineCitations(message.content, message.citations);

  return (
    <article className="research-chat-message rounded-xl border border-border bg-card p-5 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-primary">
          <Sparkles className="size-3.5" />
          {t("chat.aiSynthesis")}
        </span>
        <span className="text-xs text-muted-foreground">
          {resolvedCitations.length > 0
            ? t("chat.sourcesCount", { count: resolvedCitations.length })
            : t("chat.toolTraceNote")}
        </span>
      </div>
      <MarkdownMessage
        content={displayContent}
        citations={resolvedCitations}
        onCitationSelect={onSelectPaper}
      />
      {resolvedCitations.length > 0 && (
        <SourceList
          citations={resolvedCitations}
          onSelectPaper={onSelectPaper}
        />
      )}
    </article>
  );
}

export function ChatView({
  workspace,
  sessionTopic,
  onSelectPaper,
}: ChatViewProps) {
  const { t, language } = useTranslation();
  const perspectiveQuestions = useMemo(
    () => getPerspectiveQuestions(sessionTopic, language),
    [sessionTopic, language],
  );
  const {
    messages,
    draft,
    setDraft,
    isAnswering,
    collectedPapers,
    sendMessage,
    retryAnswer,
    clearConversation,
    resumeAnswer,
  } = workspace;
  const collectedCount = collectedPapers.length;
  const composerRef = useRef<HTMLFormElement>(null);
  const [waitingSeconds, setWaitingSeconds] = useState(0);
  const latestMessage = messages[messages.length - 1];
  const loadingMessage =
    latestMessage?.role === "assistant" && latestMessage.status === "loading"
      ? latestMessage
      : null;

  useEffect(() => {
    if (messages.length === 0) return;
    const frame = requestAnimationFrame(() =>
      composerRef.current?.scrollIntoView({ block: "end" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [messages.length, latestMessage?.status]);

  useEffect(() => {
    if (!loadingMessage) return;
    setWaitingSeconds(0);
    const started = Date.now();
    const timer = window.setInterval(
      () => setWaitingSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [loadingMessage?.id]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      sendMessage(draft);
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-5">
        <p className="truncate text-sm text-muted-foreground">
          {t("chat.scopeNote")}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearConversation}
          disabled={messages.length === 0 || isAnswering}
        >
          {t("chat.newConversation")}
        </Button>
      </div>

      <div className="flex-1 bg-background/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
          {messages.length === 0 && (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <Sparkles className="size-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-foreground">
                {t("chat.emptyTitle")}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                {t("chat.emptyDescription")}
              </p>
              {/* STORM-style perspective questions (feedback 02/12): gợi ý 4 góc
                nhìn khi user bí — chỉ hiện khi corpus có paper. */}
              {collectedCount > 0 && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {perspectiveQuestions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      disabled={isAnswering}
                      onClick={() => sendMessage(question)}
                      className="max-w-[min(80vw,28rem)] break-words rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {messages.map((message) =>
            message.role === "user" ? (
              // Tin nhắn user THU GỌN (feedback 05/12): bubble nhỏ căn phải,
              // tách biệt rõ với khối AI synthesis lớn — user khó nhận ra tin
              // của mình khi nó dài bằng khối trả lời.
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[75%] rounded-2xl rounded-br-sm bg-accent px-4 py-2.5 text-accent-foreground">
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {message.content}
                  </p>
                </div>
              </div>
            ) : (
              <AssistantMessage
                key={message.id}
                message={message}
                onSelectPaper={onSelectPaper}
                onRetry={retryAnswer}
                onResume={resumeAnswer}
                isAnswering={isAnswering}
              />
            ),
          )}
          {/* Cầu nối Trợ lý → Academic Search (feedback 02/12): message cuối
              có openalexQuery (agent vừa search OpenAlex) → nút 1-click mở
              tab Search với keywords đã điền sẵn. Chỉ hiện trên lượt vừa chat
              (openalexQuery không persist qua history). */}
          {(() => {
            const last = messages[messages.length - 1];
            if (!last || last.role !== "assistant" || !last.openalexQuery)
              return null;
            return (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isAnswering}
                  onClick={() => {
                    workspace.setSearchForm((prev) => ({
                      ...prev,
                      query: last.openalexQuery!,
                    }));
                    workspace.setView("search");
                  }}
                >
                  <Search className="size-4" />
                  {t("chat.openInSearch")}
                </Button>
              </div>
            );
          })()}
          {/* Cầu nối Trợ lý → tab chức năng (feedback 05/12): message cuối có
              actionHint (agent vừa chạy run_screening/generate_synthesis qua
              pipeline thật) → nút 1-click mở đúng tab xem kết quả. Không persist
              qua history — như openalexQuery. */}
          {(() => {
            const last = messages[messages.length - 1];
            if (!last || last.role !== "assistant" || !last.actionHint)
              return null;
            const isScreening = last.actionHint === "screening";
            return (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isAnswering}
                  onClick={() =>
                    workspace.setView(isScreening ? "screening" : "compare")
                  }
                >
                  {isScreening ? (
                    <ListChecks className="size-4" />
                  ) : (
                    <Table2 className="size-4" />
                  )}
                  {t(isScreening ? "chat.openScreening" : "chat.openCompare")}
                </Button>
              </div>
            );
          })()}
        </div>
      </div>

      <form
        ref={composerRef}
        onSubmit={(event) => {
          event.preventDefault();
          sendMessage(draft);
        }}
        className="research-chat-compose shrink-0 border-t border-border bg-card px-4 py-3 sm:px-5"
      >
        <div className="mx-auto w-full max-w-3xl">
          {loadingMessage && (
            <p
              role="status"
              aria-live="polite"
              className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-primary"
            >
              <span
                className="size-2 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>
                {loadingMessage.progressLabel || t("chat.waitingStatus")}
              </span>
              <span className="text-muted-foreground">
                {t("chat.waitingSeconds", { seconds: waitingSeconds })}
              </span>
            </p>
          )}
          {collectedCount === 0 && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
              <TriangleAlert className="size-3.5 shrink-0" />
              {t("chat.corpusNote")}
            </p>
          )}

          <div className="rounded-xl border border-input bg-card shadow-sm transition-shadow focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30">
            <Textarea
              id="research-chat-input"
              name="question"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("chat.askPlaceholder")}
              aria-label={t("chat.askAria")}
              disabled={isAnswering}
              className="min-h-[44px] resize-none border-0 px-4 py-2 shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center justify-between gap-3 px-3 pb-2">
              <span className="truncate text-xs text-muted-foreground">
                {t("chat.workingSetCount", { count: collectedCount })}
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={!draft.trim() || isAnswering}
              >
                <Send className="size-4" />
                {isAnswering ? t("chat.answering") : t("chat.ask")}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
