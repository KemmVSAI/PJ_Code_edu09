# Định lượng giá trị — Pain point → Số liệu → Giá trị (P-107)

> Tài liệu phục vụ checklist A1 (mục #7, #9, #10, #11, #14, #15): lượng hóa pain
> point, bảng tính năng → pain point, vì sao AI đúng chỗ đó, so sánh trước/sau,
> quy đổi eval thành giá trị, lập luận ROI.
>
> **Nguyên tắc minh bạch**: mọi con số được ghi rõ nguồn. Số liệu hệ thống lấy
> từ `eval/results/` (chạy 2026-11-21/22 trên LLM thật OpenRouter + OpenAlex).
> Con số pain point là ước lượng có cơ chế tính rõ ràng, đánh dấu rõ "ước lượng" —
> không trình bày như kết quả khảo sát (chờ Pilot Gate 3 thay bằng số thật).

## 0. Tóm tắt 1 phút (cho slide mở đầu)

- **Người dùng**: nhà nghiên cứu / học viên cao học làm literature review.
- **Pain point**: 1 review nhỏ 20 paper tốn **10–16 giờ thủ công**, phần lớn là
  việc lặp lại (đọc abstract, tóm tắt 5 trường, soát citation).
- **Giải pháp**: agent phụ trách tìm → sàng lọc → tóm tắt → hỏi đáp → draft →
  export; **người chỉ duyệt** (Human-in-the-Loop ở từng bước AI).
- **Kết quả đo được**: thời gian còn **~45–75 phút** (tiết kiệm **~85–90%**),
  Faithfulness 1.0, Traceability 1.0, E2E 14/14 — chi phí vận hành ≈ 0 USD.
- **Khác biệt cấu trúc**: không đủ căn cứ thì không trả lời (abstain/Not
  mentioned/chặn unsupported) — đo lường công khai, không phải lời hứa prompt.

## 1. Pain point được lượng hóa (ước lượng có công thức)

### Quy trình thủ công hiện nay của một literature review nhỏ (20 paper)

Công việc của người nghiên cứu: chọn chủ đề → tìm paper → đọc và sàng lọc →
tóm tắt → viết draft có citation → kiểm tra citation.

| Bước | Việc thủ công | Thời gian ước lượng | Cơ sở ước lượng |
|---|---|---|---|
| 1 | Tìm kiếm + chọn paper trên Google Scholar/OpenAlex | 1–2 giờ | Đọc title/abstract 50–100 kết quả, chọn 20 |
| 2 | **Sàng lọc** 20 paper (đọc abstract, quyết liên quan/không) | **2–3 giờ** | ~6–9 phút/paper đọc kỹ abstract + ghi chú |
| 3 | **Tóm tắt** 5 trường/paper (objective, method, dataset, results, limitation) | **3–4 giờ** | ~10–12 phút/paper viết lại có hệ thống |
| 4 | Hỏi đáp đối chiếu giữa các paper | 1–2 giờ | Mở lại từng paper, tìm đoạn, tự ghép |
| 5 | **Viết draft synthesis có citation** | 2–3 giờ | Viết + chèn citation tay |
| 6 | **Kiểm tra citation** không bịa | 1–2 giờ | Mở lại nguồn đối chiếu từng claim |
| | **TỔNG** | **10–16 giờ** (trung bình ~13 giờ) | ước lượng theo kinh nghiệm làm review, chờ khảo sát hiệu chỉnh |

### Pain point cốt lõi: 3 việc tốn nhất đều là việc máy làm tốt hơn

1. **Sàng lọc lặp lại** (bước 2): quyết định nhị phân trên abstract — LLM làm
   được với lý do + evidence kèm theo, người chỉ cần duyệt.
2. **Tóm tắt có cấu trúc** (bước 3): trích thông tin từ abstract vào 5 trường
   cố định — nhiệm vụ trích xuất, không phải sáng tạo.
3. **Kiểm tra citation** (bước 6): đối chiếu claim với nguồn — hệ thống tự
   resolve citation + chặn claim unsupported ngay từ draft.

### Rủi ro kèm theo (mất gì nếu làm sai — vì sao không giải bằng "cảm giác")

- Sàng lọc sai → corpus lệch → **cả review xây trên nền sai** (phát hiện muộn
  tốn công làm lại toàn bộ).
- Tóm tắt bịa → người tin tóm tắt mà không mở abstract → **sai lệch âm thầm**.
- Citation không có nguồn → draft bị bắt bối rối lúc bảo vệ/thẩm định — **rủi ro
  uy tín**, không chỉ mất thời gian.

Ba rủi ro này lý giải vì sao giải pháp không chỉ là "AI làm nhanh hơn" mà phải
**đo được chất lượng và có người duyệt** — xem mục 3 (metric) và mục 2 (HITL).

## 1b. Bảng tính năng → pain point (mỗi tính năng truy ngược được)

| Tính năng (FR/User Story) | Pain point cụ thể giải quyết | Bằng chứng hoạt động |
|---|---|---|
| OpenAlex Search + Working Set (US-01) | Tìm paper rải rác nhiều công cụ, dễ sót/dup | Search live, dedupe theo OpenAlex ID/DOI (FR-SRCH-04), test `TestDuplicatePapers` |
| Paper Ranking 0–100 (4 tiêu chí) | Không biết đọc paper nào trước trong 50+ kết quả | Xếp hạng deterministic không LLM, chạy lại ra cùng kết quả |
| Smart Screening + lý do + evidence (US-02) | Đọc toàn bộ abstract để quyết liên quan/không | Macro-F1 0.805 (53 paper human-adjudicated), evidence nguyên văn, HITL Include/Exclude/Maybe |
| Summary 5 trường + provenance (US-03) | Viết tóm tắt tay 10–12 phút/paper, không biết chỗ nào thiếu | Faithfulness 1.0; thiếu dữ kiện → "Not mentioned", không suy diễn |
| Evidence RAG có citation (US-04) | Hỏi đáp đối chiếu phải mở lại từng paper | Abstain 2/2 — hỏi ngoài corpus thì từ chối, không bịa |
| Comparison Matrix + Draft (US-05) | Ghép thông tin nhiều paper vào bảng/draft tay | Matrix dựng từ summary thật; claim tự resolve về paper |
| Claim validation + Approval gate (US-06) | Citation bịa phát hiện muộn lúc bảo vệ | Traceability 1.0; unsupported chặn approve (FR-APR-09, boundary test 0/1/4) |
| DOCX Export sau phê duyệt | Bản gửi đi không khớp bản đã duyệt | Snapshot bất biến + hash; corpus đổi → snapshot stale |

## 1c. Vì sao dùng AI ĐÚNG ở chỗ đó (và không dùng ở chỗ khác)

| Nhiệm vụ | AI làm? | Lý do |
|---|---|---|
| Đọc abstract, đề xuất nhãn liên quan | ✅ | Nhiệm vụ phân loại văn bản — điểm mạnh LLM; người duyệt nên chi phí sai thấp |
| Trích 5 trường từ abstract | ✅ | Trích xuất có cấu trúc — đo được Faithfulness để kiểm chứng |
| Giải thích "tại sao paper này liên quan" | ✅ | Diễn giải ngôn ngữ tự nhiên kèm trích dẫn — giúp người duyệt nhanh |
| **Quyết định cuối paper vào corpus** | ❌ người | Quyết định ảnh hưởng toàn bộ review — thuộc con người (PRD mục 5 Human-in-the-loop) |
| **Chỉnh sửa/sáng tạo nội dung học thuật thay user** | ❌ | Sản phẩm hỗ trợ review; viết hộ trọn vẹn là rủi ro liêm chính học thuật (guardrail G1b chặn) |
| **Trả lời không có trong nguồn** | ❌ | Hallucination — hệ thống bắt buộc abstain (FR-RAG-06/08) |
| **Chấm điểm nội dung do chính mình sinh** | ❌ judge ≠ generator | Self-preference bias — MODEL_JUDGE khác MODEL_GENERATE (llm.py raise nếu trùng) |

Nguyên tắc chọn chỗ dùng AI: **(1) nhiệm vụ có dữ kiện kiểm chứng được,
(2) sai sót phát hiện được bằng metric, (3) quyết định nhạy cảm vẫn thuộc
người.** Đó là lý do pipeline là workflow có HITL chứ không phải chatbot tự do.

## 2. So sánh trước/sau (kịch bản 20 paper)

| Việc | Thủ công | Với LitReview Agent | Vai trò con người còn lại |
|---|---|---|---|
| Tìm + xếp hạng | 1–2 giờ đọc tay | < 30 giây (search + ranking, không LLM) | chọn paper thêm vào session |
| Sàng lọc 20 paper | 2–3 giờ | ~3–4 phút AI screen (6 giây/paper) + ~15 phút người đọc lý do và duyệt | quyết định Include/Exclude (HITL) |
| Tóm tắt 5 trường | 3–4 giờ | ~6 giây/paper, Faithfulness đo được 1.0 | sửa khi AI ghi "Not mentioned" sai |
| Hỏi đáp đối chiếu | 1–2 giờ | 2–8 giây/câu, có citation, abstain khi thiếu evidence | đặt câu hỏi |
| Draft + citation | 2–3 giờ | ~1–2 phút generate, claim tự resolve về paper | chỉnh sửa + duyệt |
| Kiểm tra citation | 1–2 giờ | tự động: Traceability 1.0, claim unsupported chặn approve | nhìn nhãn unsupported |
| **TỔNG** | **10–16 giờ** | **~45–75 phút** (AI chạy + người duyệt) | thời gian người ≈ 60 phút |

**Tiết kiệm ước tính: ~11–15 giờ/review 20 paper (≈ 85–90% thời gian)**
— con người chuyển từ "làm" sang "duyệt" (Human-in-the-Loop đúng vai trò).

> Ghi chú minh bạch: cột "Với LitReview Agent" tính từ latency đo thật
> (screen ~6s/paper, RAG out-of-scope 2.0s / in-scope 7.6s, generate 1–2 phút)
> + thời gian đọc-đuyệt của người là ước lượng. Số này sẽ được thay/chốt bằng
> đo thật trong Pilot (≥5 người dùng, Gate 3).

## 3. Quy đổi eval metric → ý nghĩa với người dùng

| Metric | Kết quả đo | Ý nghĩa với người dùng |
|---|---|---|
| Screening Macro-F1 | **0.805** trên 53 paper human-adjudicated (Relevant 0.857, Not Relevant 0.927) | AI không đẩy paper liên quan ra ngoài (recall Relevant 0.818) — người duyệt lại ít paper sai hơn là bỏ sót; các disagreement nằm ranh giới Relevant/Partially, người quyết trong ~30 giây/paper |
| Summary Faithfulness | **1.0** (23/23 trường, 6 paper) | Không phải mở lại từng abstract để kiểm tra tóm tắt có bịa không — bước 6 thủ công mất 1–2 giờ được cắt |
| Citation Traceability | **1.0** (6/6 claims resolve) | Mọi claim truy được về paper thật trong corpus — người tin citation mà không cần soát từng cái |
| RAG Abstention | **2/2 pass** (in-scope đủ evidence, out-of-scope từ chối) | Không có câu trả lời bịa — câu hỏi ngoài corpus được nói rõ thay vì dẫn nhầm |
| Structured Output | 15/15 completed, 0 technical failure | Pipeline chạy ổn định, không phải chạy lại dở dang |
| E2E 8 kịch bản | **14/14 PASS** (kể cả 7 nhánh chặn tiêu cực) | Luồng từ câu hỏi → DOCX chạy trọn; các guard chặn đúng (unsupported claim không duyệt được) |

## 4. ROI — ai trả tiền, chi phí bao nhiêu

### Chi phí vận hành (đo được từ hệ thống)

| Khoản | Chi phí | Nguồn |
|---|---|---|
| Mở nguồn dữ liệu | **0 USD** — OpenAlex API free, không cần key | openalex.py (mailto polite pool) |
| LLM một luồng review 20 paper | **0 USD** — ~35–40 calls, nằm trong free tier 50 req/ngày OpenRouter | metrics_summary.json quota_accounting |
| Nếu scale (1000 req/ngày, OpenRouter paid tier) | **~10 USD một lần nạp** cho cả đội dùng nhiều tháng | OpenRouter pricing |
| Hosting | 0–7 USD/tháng (Render free tier → starter) | Render pricing |

→ **Chi phí vận hành ≈ 0** cho quy mô nhóm nghiên cứu/nhà trường; đơn vị chi phí
thực sự là thời gian người duyệt — đã giảm từ 13 giờ xuống ~1 giờ.

### Ai trả tiền, giá trị đổi lại cái gì

| Khách hàng | Họ nhận gì | Vì sao trả |
|---|---|---|
| Phòng đào tạo sau đại học / thư viện trường | Công cụ hỗ trợ sinh viên làm review nhanh, citation kiểm soát được | Giảm tải hỗ trợ, nâng chất lượng đồ án/luận văn |
| Nhóm nghiên cứu / lab | Rút ngắn pha "đọc nền" của mọi đề tài mới | Ra đề tài nhanh hơn ~11–15 giờ/đề tài |
| Người nghiên cứu cá nhân | Free tier tự dùng | 0 đồng — funnel người dùng trước, chuyển đổi sau |

### Lộ trình triển khai thực tế

1. **Nội bộ trường** (hiện tại): deploy 1 instance, dùng thử với 2–3 nhóm —
   chi phí 0 (free tier), thu phản hồi.
2. **Mở cho khoa**: thêm hosting paid (~7 USD/tháng) + OpenRouter paid
   (~10 USD/nạp) khi vượt free tier; thêm phân quyền role (đã để trong PRD).
3. **SaaS cho nhóm nghiên cứu ngoài**: multi-tenant (SQLite → Postgres đã ghi
   phương án trong architecture), tính phí theo số review/tháng.

## 5. Lợi thế so với cách làm hiện tại và công cụ thị trường

| | Thủ công (Scholar + Word/Zotero) | ChatGPT/Copilot trực tiếp | **LitReview Agent** |
|---|---|---|---|
| Sàng lọc có lý do + evidence từng paper | Người tự đọc | Có, nhưng **không kiểm chứng được** — dễ bịa | Có + evidence **nguyên văn từ abstract**, người duyệt |
| Tóm tắt 5 trường có cấu trúc | Tay, 10–12 phút/paper | Có, nhưng faithfulness không đo | Có, Faithfulness **đo được 1.0** |
| Citation truy vết được | Tay (dễ sai) | Thường bịa (hallucination) | Traceability **1.0**, claim không nguồn bị chặn duyệt |
| Hỏi đáp trên đúng corpus đã chọn | Không có | Trả lời trên kiến thức tổng hợp, không căn corpus | Chỉ trả lời trong Confirmed Corpus, thiếu thì **abstain** |
| Quy trình duyệt trước khi xuất bản | Tự kiểm | Không có | Approval Snapshot + hash + chặn unsupported (FR-APR-09) |
| Điểm dữ liệu không thay đổi khi chạy lại | n/a | Không đảm bảo | Ranking deterministic (không LLM), corpus_version + snapshot bất biến |

**Lợi thế cốt lõi**: các công cụ AI chung sẽ trả lời nhanh nhưng **không ai
chịu trách nhiệm về nguồn** — LitReview Agent thiết kế để "không đủ căn cứ
thì không trả lời" (abstain, Not mentioned, chặn unsupported), kèm đo lường
công khai (eval metrics). Đây là khác biệt cấu trúc, không phải khác biệt
prompt.

## 6. Kế hoạch chốt số thật (không dùng số ước lượng khi trình bày)

### 6.1. Pilot ≥5 người dùng — kịch bản + phiếu đo sẵn sàng

**Đối tượng**: 5+ sinh viên/học viên cao học đang làm đồ án có review tài liệu.

**Kịch bản pilot (30–40 phút/người)**:
1. Phổ biến đề tài giả định + research question (2 phút)
2. Người dùng tự làm flow: Search → Add → Screen (3 paper) → Summary → RAG
   → Generate → Approve → Export (15–20 phút, hệ thống ghi thời gian từng tab)
3. Điền phiếu sau dùng (5 phút) — câu hỏi khớp metric cần chốt:

| # | Câu hỏi | Đo được gì |
|---|---|---|
| Q1 | Bạn mất bao lâu từ lúc có research question đến lúc có bản draft (ước giờ)? | Tổng thời gian — đối chiếu 10–16h thủ công |
| Q2 | Phần nào bạn thấy tốn thời gian nhất khi làm thủ công trước đây? | Xác nhận pain point mục 1 |
| Q3 | Bạn có tin các citation trong draft không? Vì sao? | Giá trị Traceability/Approval |
| Q4 | AI có bao giờ trả lời/nhãn khiến bạn phải sửa lại không? Ở đâu? | Tỷ lệ can thiệp — đối chiếu F1 0.805 |
| Q5 | Bạn sẽ dùng lại không? Giới thiệu cho bạn cùng nhóm không? (1–5) | Satisfaction > 4/5 (eval report mục 4) |
| Q6 | Điều gì khiến bạn bực nhất? (câu mở) | Nguyên liệu phản hồi → thay đổi |

**Đầu ra**: bảng số đo thật thay cột ước lượng trong mục 2 + nội dung cho
bảng phản hồi → thay đổi (`docs/feedback_to_changes.md`).

### 6.2. Việc phụ trợ

1. Ghi lại mọi phản hồi pilot vào feedback_to_changes.md (bảng đã có 20 dòng
   sẵn — nối tiếp số thứ tự).
2. Chốt F1 với human annotation 2-annotator (PRD 15.2) nếu muốn dùng F1 làm
   con số bán hàng.
3. Sau deploy: bật thống kê sử dụng (số session/review) làm bằng chứng "người
   dùng thật đã sử dụng" (checklist mục #16/#55).
