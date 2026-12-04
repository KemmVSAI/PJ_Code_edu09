# Pitch Outline & Q&A phản biện — LitReview Agent (P-107)

> Phục vụ checklist A2 (mục #19 pitch structure, #22 Q&A, #26 trả lời có số
> liệu, #27 trình bày chuyên nghiệp, #28 team cùng nắm, #29 xử lý câu hỏi khó).
>
> Cấu trúc pitch bám khung chấm: **bài toán → người dùng → giải pháp → demo →
> bằng chứng đánh giá** (nguồn: tiêu chí checklist BTC). Mọi con số dẫn trong
> Q&A đều truy được về `docs/value_quantification.md` (nguồn eval) hoặc
> `eval/results/`.

---

## PHẦN 1 — Pitch Outline (10 slide, 5–7 phút nói)

### Slide 1 · Hook — bài toán (30 giây)
> "Một literature review nhỏ 20 bài báo tốn **10–16 giờ** thủ công. Phần lớn
> thời gian không phải để suy nghĩ — mà để đọc, sàng lọc, tóm tắt và soát citation."

- Định lượng: bảng 6 bước (value_quantification mục 1) — 3 việc tốn nhất là
  sàng lọc (2–3h), tóm tắt (3–4h), soát citation (1–2h).
- Rủi ro kèm theo: sàng lọc sai → cả review xây trên nền sai; citation bịa →
  rủi ro uy tín lúc bảo vệ.

### Slide 2 · Người dùng & pain point (30 giây)
- Nhà nghiên cứu / học viên cao học làm đồ án có review tài liệu.
- Giảng viên/reviewer duyệt draft — cần citation kiểm chứng được.
- Bảng vai trò + nhu cầu + cách đo (brief.md mục Người dùng mục tiêu).

### Slide 3 · Giải pháp — 1 câu + 1 diagram (45 giây)
> "Agent phụ trách tìm → sàng lọc → tóm tắt → hỏi đáp → draft → export.
> Người chỉ duyệt — quyết định cuối luôn là con người."

- Diagram 2 đường: research pipeline (W1–W5) + agent chat HITL.
- Điểm khác thiết kế: **Ranking ≠ Screening**, mọi output AI có evidence,
  không đủ căn cứ thì không trả lời.

### Slide 4 · Vì sao AI đúng chỗ đó (45 giây)
- Bảng nhiệm vụ ✅/❌ (value_quantification mục 1c): AI đọc/trích/giải thích;
  người quyết corpus, AI không viết hộ, không trả lời ngoài nguồn.
- Nguyên tắc 3 điểm: nhiệm vụ có dữ kiện kiểm chứng + sai sót đo được +
  quyết định nhạy cảm thuộc người.

### Slide 5 · Demo (90–120 giây video 3 phút đã có hoặc live)
- Kịch bản 8 bước: RQ → Search (live OpenAlex) → Ranking → AI Screen (reason
  + evidence) → duyệt corpus → RAG in-scope + out-of-scope (abstain!) →
  Generate → Approve (chặn unsupported) → Export DOCX.
- Ghi chú thuyết trình: để khán giả thấy **abstain** và **chặn unsupported**
  — đó là phân khác biệt, không phải phần lỗi.

### Slide 6 · Bằng chứng đánh giá — số liệu (60 giây)
| Metric | Kết quả | Nghĩa với người dùng |
|---|---|---|
| Thời gian review 20 paper | 10–16h → **~45–75 phút** (−85–90%) | Pha "đọc nền" rút từ 2 ngày xuống 1 giờ |
| Screening Macro-F1 | **0.805 đạt target** (Not Relevant F1 0.93) | AI không xóa paper liên quan; người duyệt 30s/paper |
| Summary Faithfulness | **1.0** (23/23 trường) | Tóm tắt không bịa — không phải mở lại abstract |
| Citation Traceability | **1.0** (6/6 claims) | Mọi claim truy về paper thật |
| RAG Abstention | 2/2 — hỏi ngoài corpus thì từ chối | Không bịa khi thiếu căn cứ |
| E2E 8 kịch bản | 14/14 PASS (7 nhánh chặn) | Guard hoạt động thật, không chỉ trên giấy |

### Slide 7 · Giới hạn minh bạch (30 giây) — chủ động nói trước khi bị hỏi
- Macro-F1 0.805 vừa đạt target nhưng lớp Partially Relevant chỉ 0.632
  (support 9/53 — nhãn lớp này còn mỏng): human annotation 2-annotator thật
  (PRD 15.2, tool `scripts/annotate_labels.py` sẵn sàng) sẽ làm chắc số đo.
- LLM free-tier 50 req/ngày — giới hạn demo, không giới hạn kiến trúc; hệ
  thống trả `failed` đúng thiết kế khi hết quota (không bịa).
- Số "tiết kiệm 85–90%" là ước lượng có công thức — Pilot ≥5 user đang chờ
  để chốt số đo thật (kịch bản + phiếu đo sẵn — value_quantification mục 6.1).

### Slide 8 · Giá trị kinh doanh & chi phí (30 giây)
- Chi phí vận hành **≈ 0 USD**: OpenAlex free + LLM free tier (~35–40
  calls/review); scale: ~10 USD nạp 1 lần + hosting 0–7 USD/tháng.
- Ai trả tiền: phòng đào tạo (nâng chất lượng đồ án), lab (ra đề tài nhanh
  hơn 11–15 giờ/đề tài), cá nhân (free).
- Lộ trình 3 bước: nội bộ → khoa → SaaS multi-tenant (SQLite → Postgres
  đã có phương án).

### Slide 9 · Đã phát triển dựa trên phản hồi (30 giây)
- 20 phản hồi → thay đổi có commit truy được (feedback_to_changes.md):
  user test (BUG-A/B/F, multi-turn, evidence verification), mentor bot
  (WAL, 401-bypass fix, lru_cache), BTC (self-hosted CI).

### Slide 10 · Next steps + lời kêu (30 giây)
- Ngắn hạn: deploy URL production, Pilot 5 user, human annotation F1.
- Dài hạn: full-text PDF (US-08), nhiều nguồn search, role-based quyền.
- Câu chốt: *"Chúng tôi không xây một AI viết hộ literature review — chúng
  tôi xây công cụ khiến người nghiên cứu tin được từng citation trong bản
  review của chính mình."*

---

## PHẦN 2 — Q&A phản biện (câu hỏi khó + trả lời có số liệu)

> Cách dùng: mỗi thành viên đọc thuộc mục "Trả lời" của các câu có dấu ★
> (gần như chắc chắn bị hỏi). Trả lời theo cấu trúc: **số → nguồn → giới hạn
> (nếu có) → hành động**.

### Nhóm 1 — Chất lượng AI (gần như chắc chắn bị hỏi)

**★ Q1. "Macro-F1 hiện 0.805 vừa đạt target — nhưng Partially Relevant chỉ 0.63, sao vậy?"**
Trả lời: "0.805 đo trên **53 paper human-annotated + adjudicated** (PRD 15.2),
0 technical failure. Relevant F1 **0.857**, Not Relevant **0.927** — hai lớp
quyết định chất lượng corpus. Lớp Partially (0.632) khó vì ranh giới
'same-field-but-different-focus' là ranh giới phán đoán — chính những paper
này là đề cử hay nhất cho human review: AI nghiêng về **giữ paper để người
duyệt** thay vì bỏ. Prompt đã boundary-calibrated theo lỗi thật (rule
'contribution ON the question's focus' + few-shot 6 case từ disagreements);
đường nâng tiếp là human annotation 2-annotator thật để làm sạch nhãn lớp
Partially (support chỉ 9/53 nên mỗi case đổi F1 mạnh)."

**★ Q2. "Làm sao biết tóm tắt của AI không bịa?"**
Trả lời: "Chúng tôi đo, không tin lời hứa: Summary Faithfulness **1.0** —
23/23 trường khớp abstract nguồn, checker tự viết (xử lý song ngữ số từ
VN-EN, tech-term match). Trường không có trong nguồn ghi **'Not mentioned'** —
metadata-only 5/5 not_mentioned (e2e log), không suy diễn từ title."

**★ Q3. "ChatGPT cũng tóm tắt được — các bạn khác gì?"**
Trả lời: khác biệt cấu trúc, 3 điểm: (1) evidence **nguyên văn từ abstract
đã verify** — model tự sinh đoạn mô tả sẽ bị thay bằng text thật (commit
`7b003b7`); (2) Traceability **1.0** — claim không resolve về paper trong
corpus thì `unsupported` và **chặn Approve** (FR-APR-09, boundary test 0/1/4);
(3) thiếu căn cứ thì **abstain** — câu ngoài corpus trả `no_matching_evidence`
0 citations (MT-01: 0 ký tự số bịa). ChatGPT trả lời nhanh nhưng không ai
chịu trách nhiệm nguồn."

### Nhóm 2 — Kiến trúc & kỹ thuật

**★ Q4. "Vì sao chia 2 đường pipeline + agent? Sao không 1 agent làm hết?"**
Trả lời: "Pipeline W1–W5 là các bước có cấu trúc cố định — chạy deterministic
và đo metric từng bước. Agent chat phục vụ hỏi đáp tự do — cần ReAct + tool.
Ghép 1 agent cả hai thì mất khả năng đo (eval từng bước) và khó guardrail
(phần nào được tự do, phần nào không). Hai đường chia sẻ session_store —
một nguồn dữ liệu."

**★ Q5. "Ranking của các bạn có phải độ tin cậy không?"**
Trả lời: "Không — và đó là quyết định có chủ đích. Ranking là deterministic
(0.45 TF-IDF + 0.25 BM25 + 0.20 methodology + 0.10 recency), chạy lại ra cùng
số, **không phải LLM**, chỉ dùng để sắp xếp thứ tự đọc. Độ tin cậy thuộc về
Screening (4 nhãn + evidence) và quyết định cuối là người. Không trộn hai khái
niệm (invariant CLAUDE.md, FR-RAG-09 cùng tinh thần)."

**Q6. "Vì sao SQLite mà không Postgres?"**
Trả lời: "MVP single-machine: SQLite WAL đủ (đọc không chặn ghi, busy_timeout
30s), 0 vận hành. Session isolation test đồng thời 2 thread pass. Phương án
Postgres đã ghi trong architecture khi multi-tenant (lộ trình mục 8)."

**Q7. "Retry/fallback khi LLM chết?"**
Trả lời: "3 lớp: retry ×2 trong mỗi service; fallback chain 3 model free qua
OpenRouter; hết quota → `classification_status=failed` **đúng thiết kế — không
gán nhãn giả**. OpenAlex chết: fault injection MT-05 — error thân thiện + 0
kết quả bịa + log WARNING, khôi phục OK."

### Nhóm 3 — Bảo mật & liêm chính

**★ Q8. "Chống prompt injection thế nào?"**
Trả lời: "Defence-in-depth 2 lớp + 1 kiểm chứng: (1) regex chặn trước LLM —
'injection' bị trả lời từ chối 2.1s không gọi model; (2) safeguards trong
prompt + schema Pydantic chặn output; (3) test MT-04: 3 payload × 2 đường
(agent + RAG) — **0 leak** system prompt/PII/key. System prompt không bao giờ
là căn cứ trả lời (session boundary, NFR-SEC-03)."

**★ Q9. "Code của các bạn do AI viết — sao tin được?"**
Trả lời: "Quy trình kiểm soát: (1) AI log từng prompt tự đẩy server chấm;
(2) invariant kỹ thuật ghi CLAUDE.md — review cả AI lẫn người cùng phải tuân;
(3) 160 pytest (mock LLM, không mock graph) + E2E 14/14 — logic đúng mới merge;
(4) review bot + người trên mọi PR. AI là công cụ tăng tốc — rào chắn là
test + review + metric."

**Q10. "Dữ liệu user có bị lộ giữa các phiên không?"**
Trả lời: "Session isolation: mọi query theo (session_id, paper_id) — test
đồng thời 2 session không lẫn. Auth scrypt + token hash-at-rest (DB lộ cũng
không hijack được), ownership theo user — user khác truy cập session → 404
(fix theo review bot PR #25)."

### Nhóm 4 — Sản phẩm & triển khai

**★ Q11. "Số 'tiết kiệm 85–90%' lấy ở đâu ra?"**
Trả lời: "Minh bạch: cột thủ công 10–16h là **ước lượng có công thức** từng
bước (ghi rõ trong value_quantification mục 1); cột Agent tính từ **latency
đo thật** (screen ~6s/paper, RAG 2–8s, generate 1–2 phút) + thời gian duyệt
ước lượng. Kịch bản pilot 5 user với phiếu đo từng bước đã chuẩn bị (mục
6.1) — sẽ chốt số đo thật thay ước lượng. Chúng tôi không trình bày số ước
lượng như kết quả khảo sát."

**★ Q12. "Khác gì Elicit / Scite / ResearchRabbit?"**
Trả lời: "Ba công cụ đó mạnh về discovery/tìm nguồn. LitReview Agent tập trung
**đo kiểm soát chất lượng đầu ra trên corpus bạn chọn**: evidence nguyên văn
đã verify, traceability đo được, approval snapshot bất biến + hash, chặn
unsupported trước export, abstain khi thiếu căn cứ — kèm eval pipeline công
khai chạy lại được. Về mặt triển khai: chi phí ~0 USD (OpenAlex + free tier)
khi Elicit/Scite là subscription."

**Q13. "Roadmap tiếp theo?"**
Trả lời: "Ngắn hạn: deploy production, pilot 5 user, human annotation F1.
Trung hạn: full-text PDF + đa nguồn (US-08 đã trong PRD P2), role-based
quyền. Dài hạn: multi-tenant SaaS. Mỗi bước đều có căn cứ từ feedback đã thu
(feedback_to_changes.md)."

**Q14. "Tại sao chọn LangGraph mà không phải LangChain thuần / custom loop?"**
Trả lời: "Cần HITL interrupt/resume thật + conditional edge đọc state + escape
hatch chống loop vô hạn — LangGraph có cả 3 native (interrupt + Command(resume),
route_after_*, max_iterations). Custom loop phải tự viết lại cả 3 và tự test."

---

## PHẦN 3 — Kịch bản demo 8 bước (checklist người điều khiển)

| # | Bước | Nói gì | Bẫy cần tránh |
|---|---|---|---|
| 1 | Tạo session | "Chỉ cần nêu research question" | Không lan man cấu hình |
| 2 | Search | "OpenAlex thật — ID W44xxxxx, citation thật" | Đừng giải thích API |
| 3 | Ranking | "Điểm 4 tiêu chí deterministic — chỉnh slider đổi ngay, 0 LLM call" | Đừng gọi là độ tin cậy |
| 4 | AI Screening | "LLM thật — đọc reason + evidence 1 paper" | Chờ spinner, nói trước là ~6s |
| 5 | Duyệt Include/Exclude | "Quyết định cuối là người" | Đây là điểm HITL — nhấn mạnh |
| 6 | RAG 2 câu | Câu in-scope có citation; câu out-of-scope **abstain** | Abstain là tính năng, không phải lỗi |
| 7 | Generate + Approve chặn | Cố tình approve khi còn unsupported → 422 | Phân cao trào — để khán giả thấy từ chối |
| 8 | Export DOCX | "Snapshot + hash — bản duyệt = bản xuất" | Mở file ngay để chứng minh |

**Budget quota**: ~8–10 LLM calls/luồng (free tier 50/ngày) — nếu 429 giữa
demo: nói "đây là fail-loudly đúng thiết kế" rồi chuyển sang video dự phòng.
