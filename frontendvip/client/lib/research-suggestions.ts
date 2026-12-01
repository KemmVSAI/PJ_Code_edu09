type SuggestionLanguage = "vi" | "en";

function cleanTopic(topic: string): string {
  return topic
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?。！？]+$/u, "");
}

export function getSearchSuggestions(
  topic: string,
  language: SuggestionLanguage,
): string[] {
  const subject = cleanTopic(topic);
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
  const subject = cleanTopic(topic);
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
  const subject = cleanTopic(topic);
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
