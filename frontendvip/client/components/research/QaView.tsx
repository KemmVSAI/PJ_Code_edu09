/**
 * QaView — MỘT ô chat duy nhất cho mọi câu hỏi về research session
 * (quyết định 2 — feedback 02/12: user không cần biết RAG vs Synthesis khác
 * gì, không nên phải chọn workflow. AI tự quyết định).
 *
 * Kiến trúc: agent LangGraph LÀ router tự nhiên — tool search_knowledge
 * chính là RAG trên Confirmed Corpus (retrieval verbatim + [cite:chunk_id]);
 * prompt reason node dạy agent chọn hành động theo loại câu hỏi:
 *   - câu hỏi cụ thể (số liệu/methodology/kết quả) → gọi search_knowledge
 *     lấy evidence trích nguyên văn
 *   - so sánh/tổng hợp/gaps → tổng hợp từ evidence đã lấy, từng nhận định
 *     kèm citation
 *   - không đủ căn cứ → nói rõ giới hạn (abstention, không bịa)
 * 2 workflow backend (/rag, /chat) GIỮ NGUYÊN — /rag phục vụ eval/API; UI chỉ
 * nói chuyện với agent.
 */
import { ChatView } from "./ChatView";
import type { ResearchWorkspace } from "./use-research-workspace";

interface QaViewProps {
  workspace: ResearchWorkspace;
  sessionTopic: string;
  onSelectPaper: (id: string) => void;
}

export function QaView({
  workspace,
  sessionTopic,
  onSelectPaper,
}: QaViewProps) {
  return (
    <ChatView
      workspace={workspace}
      sessionTopic={sessionTopic}
      onSelectPaper={onSelectPaper}
    />
  );
}
