# Bounded research-gap investigation

Tab **Kiểm tra gap** runs a separate, reviewable workflow after the user has confirmed at least one paper in the corpus.

1. The user can ask the LLM for one *hypothesis*, grounded in cited corpus paper IDs, or write one manually. A suggestion is never labelled as a discovered fact.
2. The user defines inclusion criteria and counterexample search terms, optionally with a publication-year range.
3. The backend searches OpenAlex with the primary query and up to two expanded variants. Each exact query, source, UTC timestamp, year limits, result count, load limit, returned paper IDs, paper metadata/abstracts, and any error are saved.
4. The user reads each candidate paper and marks whether it addresses the proposed topic, recording a reason for a decisive mark. A matching paper changes the assessment to `counterexample_found`.
5. The user can finalize either `refuted` (a matching paper exists) or `bounded_gap` (all retrieved papers were reviewed and none matched). Search errors, unclear/unreviewed papers, and a changed corpus block finalization. The report can be downloaded as JSON.
6. Draft generation excludes speculative gap claims from the LLM response and appends current `bounded_gap` findings with their investigation IDs and scope caveat. A finalized investigation cannot be edited; run a new one to revise a finding.

`bounded_gap` means **no counterexample was found among the loaded OpenAlex results under the recorded search strategy**. It does not mean the topic is globally unexplored. The workflow does not read full-text PDFs; users must inspect linked source material where an abstract is insufficient. A high `total_results` with a small `max_results` makes the coverage limit explicit in the audit record.

Endpoints: `POST /sessions/{id}/gaps/suggest`, `POST /sessions/{id}/gaps`, `GET /sessions/{id}/gaps`, `GET /sessions/{id}/gaps/{gap_id}`, `PUT /sessions/{id}/gaps/{gap_id}/papers/{paper_id}`, and `POST /sessions/{id}/gaps/{gap_id}/finalize` (all under `/api/v1`). Every endpoint checks session ownership.

Evaluation of research-gap detection against Google Scholar, chatbots, or other tools requires a separate expert-labelled benchmark and repeated searches on the same date. This feature records the evidence needed for such an evaluation; it does not claim a measured superiority result.
