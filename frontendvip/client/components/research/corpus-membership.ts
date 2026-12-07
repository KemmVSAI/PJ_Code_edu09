/** Match the backend's Confirmed Corpus rule before offering summary actions. */
export function isConfirmedCorpusMember(item: {
  review_status: string;
  final_classification: string | null;
}): boolean {
  return (
    (item.review_status === "Accepted" ||
      item.review_status === "Overridden") &&
    (item.final_classification === "Relevant" ||
      item.final_classification === "Partially Relevant")
  );
}
