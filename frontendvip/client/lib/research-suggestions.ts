type SuggestionLanguage = "vi" | "en";

function cleanTopic(topic: string): string {
  return topic
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?。！？]+$/u, "");
}

// Session trống (flow New Session — feedback 01/12) có topic = placeholder
// text, KHÔNG phải câu hỏi nghiên cứu thật → gợi ý sinh từ nó lạc đề ("Các
// bài báo nói gì về 'New research question —...'"). Cả 2 ngôn ngữ đều chặn.
const PLACEHOLDER_TOPICS = new Set([
  "Câu hỏi nghiên cứu mới — hãy tìm kiếm ở tab Tìm kiếm học thuật",
  "New research question — enter your query in the Search tab",
]);

function usableSubject(topic: string): string {
  const subject = cleanTopic(topic);
  if (!subject || PLACEHOLDER_TOPICS.has(subject)) return "";
  return subject;
}

export function getSearchSuggestions(
  topic: string,
  language: SuggestionLanguage,
): string[] {
  const subject = usableSubject(topic);
  if (!subject) return [];

  const suffixes =
    language === "vi"
      ? [
          "nghiên cứu tổng quan",
          "phương pháp nghiên cứu",
          "kết quả thực nghiệm",
        ]
      : ["systematic review", "research methods", "empirical results"];

  return [subject, ...suffixes.map((suffix) => `${subject} ${suffix}`)];
}

export function getChatSuggestions(
  topic: string,
  language: SuggestionLanguage,
): string[] {
  const subject = usableSubject(topic);
  if (!subject) return [];

  return language === "vi"
    ? [
        `Các bài báo trong session nói gì về “${subject}”?`,
        `Bằng chứng nào ủng hộ hoặc phản bác “${subject}”?`,
        `Các phương pháp nghiên cứu “${subject}” khác nhau ra sao?`,
        `Còn khoảng trống nghiên cứu nào liên quan đến “${subject}”?`,
      ]
    : [
        `What do the collected papers say about “${subject}”?`,
        `What evidence supports or challenges “${subject}”?`,
        `How do methods for studying “${subject}” differ?`,
        `What research gaps remain for “${subject}”?`,
      ];
}

export function getEvidenceSuggestions(
  topic: string,
  language: SuggestionLanguage,
): string[] {
  const subject = usableSubject(topic);
  if (!subject) return [];

  return language === "vi"
    ? [
        `Nguồn nào đưa ra bằng chứng về “${subject}”?`,
        `Kết quả nào trong các bài báo liên quan trực tiếp đến “${subject}”?`,
        `Bằng chứng về “${subject}” có những hạn chế nào?`,
      ]
    : [
        `Which sources provide evidence about “${subject}”?`,
        `Which findings directly address “${subject}”?`,
        `What are the limitations of the evidence about “${subject}”?`,
      ];
}


/**
 * STORM-style perspective-guided questions (feedback 02/12 — gợi ý khi user
 * bí không biết hỏi gì). 4 góc nhìn chuẩn của 1 literature review:
 * methodology / findings / limitations / gaps. Dùng subject = paper titles
 * hoặc research question của session.
 */
export function getPerspectiveQuestions(
  topic: string,
  language: SuggestionLanguage,
): string[] {
  const subject = usableSubject(topic);
  if (!subject) return [];
  return language === "vi"
    ? [
        `Các bài trong corpus dùng phương pháp nào để nghiên cứu "${subject}"?`,
        `Kết quả chính của các bài về "${subject}" là gì?`,
        `Các bài về "${subject}" còn hạn chế gì?`,
        `Vẫn còn khoảng trống nghiên cứu nào về "${subject}"?`,
      ]
    : [
        `What methodologies do the papers use to study "${subject}"?`,
        `What are the key findings of papers on "${subject}"?`,
        `What are the limitations of existing work on "${subject}"?`,
        `What research gaps remain regarding "${subject}"?`,
      ];
}
