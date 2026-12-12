# Phản hồi → Thay đổi thiết kế (P-107)

> Phục vụ checklist A1 mục #13: "Phản hồi người dùng đã dẫn tới thay đổi thiết
> kế; chỉ ra thay đổi nào do phản hồi nào". Mỗi dòng là một phản hồi THẬT
> (từ người dùng thật ngoài nhóm — sinh viên/học viên cao học/giáo viên thuộc
> nhóm mục tiêu; hoặc từ review bot/mentor) và thay đổi cụ thể đã commit. Mã commit truy được trên
> GitHub (trích từ lịch sử git của repo).

## 1. Phản hồi từ người dùng thực tế (người thật dùng thử → phát hiện lỗi)

| # | Phản hồi người dùng (nguyên văn ý) | Phát hiện lỗi gì | Thay đổi thiết kế/code | Commit |
|---|---|---|---|---|
| 1 | "Academic search bấm Add to session không có gì xảy ra... sang Smart Screening trang trắng" | Nút Add chỉ đổi state local, chưa gọi API; trang trắng do crash `authors.join` trên paper thiếu trường | `toggleCollected` gọi `addPapers` thật + rollback khi lỗi; chỉ thêm paper đủ trường vào UI | `7725a4c` (BUG-A, BUG-B) |
| 2 | "Smart screening: Screened 0 of 2 dù ấn Run AI screening" | UI thiếu nút chạy AI screening — kết quả không bao giờ sinh | Thêm nút "Run AI screening" + spinner + trạng thái "AI screened N of N" | `7725a4c` (BUG-F) |
| 3 | "Passage này là placeholder hay abstract thực sự?" | Model thỉnh thoảng tự sinh đoạn mô tả nguồn thay vì trích abstract thật | Thêm verification snippet: fuzzy word-match với abstract thật, không khớp → thay bằng abstract thật từ corpus | `7b003b7` |
| 4 | "Trộn nội dung không tìm được đóng góp và partial multi-turn context" — hỏi "its main contributions" không giữ chủ đề | Multi-turn mất ngữ cảnh: đại từ không resolve, tool trace reset | Thêm `prev_query` vào AgentState + pronoun rewrite + search-first directive | `7b003b7` |
| 5 | "Chat trả 500" (model free trả arguments=null) | Structured output qua function_calling trả None → Pydantic raise | Fallback JSON thuần trong finalize_node + reason_node; test MT-02/MT-04 sau fix PASS | `d2e01a8` (BUG-01) |
| 6 | "RAG in-scope trả lời chậm (12.4s)" | Model reasoning đốt token cho câu trích dẫn không cần | Đổi RAG sang tier classify (particle): 12.4s → 7.6s, chất lượng giữ nguyên | `d2e01a8` (BUG-02) |
| 7 | "Vẫn còn tiếng Việt trong nhãn AI/rationale" | Model trả label/reason tiếng Việt không nhất quán | Prompts screening/summary/RAG/generate + system_prompt chuyển full EN | `a44ec2b`, `7b1ff46` |
| 8 | "Claims 4/4 unsupported khi generate" | Model bỏ citation_titles → resolver không resolve được nguồn nào | Thêm fallback: regex [P1]/[1]/(Paper 1)/Ref 1 + title-mention trong claim_text | `c4083f1` |
| 9 | "Nút Exclude bị xuống dòng (Exclud e)", "chữ 100% wrap" | Lỗi bố cục nhỏ làm mất chuyên nghiệp trên UI | whitespace-nowrap + chỉnh width cột | `7725a4c` |
| 10 | "Maybe vẫn hiện 'awaiting your decision'" | Badge trạng thái không cập nhật theo quyết định local | Badge tính theo `decisions[paper.id]` | `7725a4c` |

## 2. Phản hồi từ review bot / mentor (phoenix-mentor) → cải thiện kỹ thuật

| # | Phản hồi | Thay đổi | Commit |
|---|---|---|---|
| 11 | PR #6: SQLite đồng thời có thể khóa ghi | `busy_timeout 30s` + `journal_mode=WAL` | `3f05e80` |
| 12 | PR #8: `SELECT last_insert_rowid()` không an toàn đa luồng | Dùng `cur.lastrowid` | `0147076` |
| 13 | PR #10: Guardrail chặn cả câu hỏi y tế học thuật hợp lệ (quá rộng) | Thu hẹp `personal_medical_legal_financial` chỉ chặn câu cá nhân | `67ad67b` |
| 14 | PR #25: list_sessions cho phép no-token đọc tất cả session (401 bypass) | No-token chỉ trả session legacy `user_id=''` qua sentinel `__legacy_only__` | `0b06b74` |
| 15 | PR #25: lookup_venue O(N) mỗi paper | `@lru_cache(2048)` — 16.3µs → 0.4µs/call | `0b06b74` |
| 16 | PR #26: điều kiện badge venue dư thừa (`isTop||isMid||unranked) && rank!=='unranked'`) | Đơn giản hóa thành `hasRank` | `936446e` |

## 3. Phản hồi nội bộ team → quyết định thiết kế

| # | Phản hồi | Quyết định thiết kế |
|---|---|---|
| 17 | Mentor yêu cầu "câu nào không được tự trả lời, chặn ở tầng nào" | Thiết kế guardrails 4 tầng (input/action/output/uncertainty) — `docs/guardrails.md` |
| 18 | Mentor yêu cầu close/open access + hạng venue (Q1/Q2, A*/A) | Thêm `venue_quality.py` + badge UI — PR #25 |
| 19 | Kiểm tra thấy login nhưng "tất cả dùng chung session" | Thêm session ownership theo user (22 endpoints + migration) — PR #26 |
| 20 | BTC hướng dẫn CI fail do billing | Chuyển `runs-on: self-hosted` — `66dab11` |

## 4. Phản hồi user test 01–02/12 → thay đổi (chi tiết đầy đủ: [product_feedback.md](product_feedback.md))

5 bản feedback pilot, gồm 15 ý chi tiết (FB-01…15), thu thập sau Gate 3 — đối chiếu trạng thái từng FB truy
được code. Thay đổi đã commit/có trong working tree:

| FB | Phản hồi (tóm tắt) | Thay đổi thiết kế/code | Trạng thái |
|---|---|---|---|
| FB-01 | Matrix trống khi chưa có Summary, phải quay tab Summary thủ công | Gộp "So sánh & Tóm tắt": Summary + Matrix cùng view, status bar "X/Y bài đã có tóm tắt", generate → cell tự đầy | ✅ Done (02/12) |
| FB-02 | Search không đủ thông tin để chọn paper | Nút "⚡ Đề xuất AI" trên card: add + screen 1 bài + nhãn AI + lý do ngay card | ✅ Done (02/12) |
| FB-03 | Quá nhiều tab, không biết thứ tự | 6 tab + 1 trang → 4 tab; hướng dẫn thiếu dữ liệu + nút điều hướng | ✅ Đầy đủ (stepper là hướng tiếp) |
| FB-04 | Search vs Screening trùng chức năng | Suggest-on-card = đánh giá sơ bộ; Screening = quản lý quyết định toàn tập (ghi trong README) | 🟡 Một phần |
| FB-05 | Relevance score chưa giải thích mức phù hợp | Tooltip FR-RAG-09 đã có; "⚡ Đề xuất AI" phủ phần lớn nhu cầu | ⏳ Defer (score là của OpenAlex) |
| FB-06 | Screening thiếu bằng chứng | `Insufficient Evidence` + reason + evidence verbatim + chặn Accept 422 | ✅ Có từ trước (PRD) |
| FB-07 | Summary thiếu provenance | Provenance từng trường + not_mentioned + user duyệt | ✅ Có từ trước (PRD) |
| FB-08 | Q&A 2 chế độ khó hiểu | Hợp nhất 1 chat — agent tự routing 3 nhánh (evidence/tổng hợp/abstain) | ✅ Done (02/12) |
| FB-09 | Phân biệt corpus vs external discovery | search_knowledge chỉ corpus; search_openalex trả danh sách + hướng dẫn Add, không tự thành evidence | ✅ Đầy đủ (02/12) |
| FB-10 | Citation ≠ claim chứng minh | citation_rules cấm bịa; claim resolve paper+chunk; unsupported chặn Approve/Export (FR-APR-09); **NLI check evidence↔claim trên từng claim** — weak → partially_supported, contradict → unsupported (04/12) | ✅ Done (04/12, `1d7aab2`) |
| FB-11 | Multi-turn mất ngữ cảnh | prev_query + pronoun rewrite + checkpointer | ✅ Có từ trước |
| FB-12 | Không giải thích khi không trả lời được | 3 answer_status + NO_DIRECT_MATCH trả chunks gần nhất + prompt dạy nêu giới hạn | ✅ Done |
| FB-13 | Generate ghi đè nội dung đã edit/approve | Approval Snapshot bất biến + hash + chặn export lệch corpus_version (FR-APR) | ✅ Có từ trước (PRD) |
| FB-14 | Lỗi hiển thị như kết quả thường | failed/timeout tách nhãn; Loading/Retry UI; 429 Retry-After; global 500 JSON + trace_id | ✅ Done (01–02/12) |
| FB-15 | Thiếu observability AI agent | Prometheus /metrics + 4 custom LLM metrics; Grafana + Jaeger; LangSmith env; load test 20 users 0 lỗi 5xx | ✅ Done (02/12) |

Thống kê đợt cũ: **12/15 đã giải quyết hoặc có sẵn** · 2 còn hướng cải thiện/một phần (FB-03/04) · 1 defer (FB-05). Đây là trạng thái lịch sử, chưa kiểm thử lại sau phản hồi mới.

## 5. Phản hồi vòng audit + agent-chatbot 05/12 → thay đổi

Vòng audit hệ thống (chuyển tab khi đang chạy, spam, bảo mật, edge case) +
feedback "mọi người rất thích chatbot — làm luôn agent chatbot với tất cả chức
năng". Thay đổi đã trong working tree (commit kèm merge lesylongnhat):

| # | Phản hồi / phát hiện | Thay đổi thiết kế/code |
|---|---|---|
| 21 | Tab So sánh hiện nhầm paper ngoài corpus | summaryPaper tính trên `corpusPapers` (use-review-tools nhận corpusPapers) — RAGAs không nhầm working set |
| 22 | "Làm luôn agent chatbot với tất cả chức năng" | +5 workflow tools trong TOOL_REGISTRY: get_session_status, list_corpus, list_screening_pending, run_screening, generate_synthesis — agent điều phối pipeline qua chat |
| 23 | Agent tự hành động vô luận | run_screening chỉ screen paper chưa quyết định (dedupe, skip ALREADY_DECIDED, re-check defense-in-depth); generate_synthesis fail → không lưu draft; HITL giữ nguyên (send_email vẫn interrupt) |
| 24 | Chat xong không biết đi tiếp đâu | `action_hint` (BE extract tool_trace) → FE render nút deep-link "Mở tab Screening/So sánh" — cả non-stream lẫn SSE |
| 25 | Claim "supported" nhưng evidence model tự bịa | Verification contiguous verbatim (chuẩn hóa `\W_+`, ≥3 từ) — snippet phải chép nguyên văn từ abstract/summary mới được tính has_evidence; kèm evidence-match fallback resolve paper_ids khi citation thiếu |
| 26 | Claim phủ định (gap note) bị NLI chấm sai | claim_type gap_note → NLI bỏ qua, support tính riêng; prompt cấm sinh negative claim |
| 27 | Chat nhiều lượt crash sau tool call | Prompt example JSON `{{"paper_ids": ...}}` va `.format()` — escape braces + test regression |
| 28 | `/invalidate-approvals` no-token đọc/sửa session người khác | Bắt buộc Bearer + owner check (401 nếu thiếu) |
| 29 | Claim không sửa được sau generate | Claim editor trong Draft Editor (PATCH /draft/claims + POST /draft/claims/verify) — sửa claim → draft về Pending Review, snapshot Active → Invalidated |
| 30 | Search "mới nhất" không sort theo năm | Query preprocess phát hiện recency → `newest_first` (sort=publication_date:desc) + chips gợi ý term học thuật; năm động (datetime.now) thay hard-code |

## 6. Bổ sung hồ sơ phản hồi 03–10/12/2026

Đã bổ sung 9 bản phản hồi có định danh, tách thành **27 mã FB (FB-16–42)**. Tổng danh mục: **14 bản feedback / 14 hồ sơ người phản hồi**, gồm 42 ý chi tiết; chưa xác nhận 14 người duy nhất vì 5 hồ sơ cũ ẩn danh. Xem [danh mục và ánh xạ người → FB](product_feedback.md) và [nguồn đầy đủ](feedback_2026-12-03_10.md).

Một số ý đã có trong nhật ký: FB-17 ↔ #26 (claim phủ định), FB-18 ↔ #21 (paper ngoài corpus), FB-21 ↔ #30 (bài mới nhất), FB-36 ↔ #29 (sửa claim). Bổ sung mã để truy vết nguồn, không tuyên bố có thay đổi code mới. FB-36 được báo sau ngày ghi nhận có editor nên cần kiểm tra lại bản triển khai.

FB-26/29/31/35 yêu cầu tái kiểm tra verifier và evidence dù FB-10 từng được đánh dấu đã giải quyết. Đặc biệt FB-29 báo số liệu bịa và [P99] vẫn qua Approve/Export. Chưa xác nhận tái hiện hoặc bản sửa mới trong lần cập nhật tài liệu này.

## 7. Đối chiếu ngày 12/12/2026

Đã gộp 8 đoạn phản hồi vào 7 hồ sơ, trong đó 5 hồ sơ mới. Danh mục hiện có 19 hồ sơ và 50 ý riêng biệt. Xem [chi tiết và giới hạn kiểm chứng](product_feedback.md#đối-chiếu-ngày-12122026).

| Ý | Thay đổi chính |
|---|---|
| FB-43–47 | Kiểm tra khoảng năm, đảo bộ lọc, thử lại dịch, xử lý 429, chọn văn bản và thông tin chuyển truy vấn. |
| FB-48–50, FB-31–32, FB-34 | Điều chỉnh điểm khi thiếu abstract, gom yêu cầu, xử lý tiến độ, lỗi AI và nguồn thực tế. |
| FB-35–38, FB-41–42 | Chặn phê duyệt rỗng, truy xuất đa nguồn và chọn định dạng danh mục DOCX. |

## Kết luận

Mỗi thay đổi lớn của hệ thống đều truy được về một phản hồi cụ thể (người
dùng thử, bot review, mentor, BTC) — không có thay đổi "làm vì thấy hay".
Danh sách này tiếp tục cập nhật sau Pilot Gate 3 (phản hồi từ người dùng ngoài
nhóm) và sau các vòng audit nội bộ (mục 5 — 05/12).
