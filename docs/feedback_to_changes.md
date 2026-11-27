# Phản hồi → Thay đổi thiết kế (P-107)

> Phục vụ checklist A1 mục #13: "Phản hồi người dùng đã dẫn tới thay đổi thiết
> kế; chỉ ra thay đổi nào do phản hồi nào". Mỗi dòng là một phản hồi THẬT
> (từ thành viên đội tự test theo vai người dùng, từ real-user test, hoặc từ
> review bot/mentor) và thay đổi cụ thể đã commit. Mã commit truy được trên
> GitHub (trích từ lịch sử git của repo).

## 1. Phản hồi từ người dùng thực tế (thành viên dùng thử → phát hiện lỗi)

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

## Kết luận

Mỗi thay đổi lớn của hệ thống đều truy được về một phản hồi cụ thể (người
dùng thử, bot review, mentor, BTC) — không có thay đổi "làm vì thấy hay".
Danh sách này tiếp tục cập nhật sau Pilot Gate 3 (phản hồi từ người dùng ngoài
nhóm).
