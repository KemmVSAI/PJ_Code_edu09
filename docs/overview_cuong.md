# Tổng quan đề tài LitReview Agent (P-107, EDU-09)

Ghi chép cách hiểu về đề tài và hệ thống, đối chiếu với code trong `src/`.

## 1. Bài toán

Làm literature review thủ công phải chuyển qua lại giữa công cụ tìm kiếm, bảng
ghi chú, trình soạn thảo và công cụ citation. Tốn thời gian nhất là sàng lọc và
đối chiếu nhiều bài báo. Khi dùng AI còn thêm một rủi ro: khó kiểm tra một nhận
định AI viết ra có thật sự nằm trong nguồn hay không.

Vì vậy trọng tâm của đề tài không phải là "AI viết hộ", mà là **mỗi nhận định
phải truy được về bằng chứng, và con người quyết định cuối cùng**.

## 2. Luồng nghiệp vụ

```
Câu hỏi nghiên cứu → Tìm trên OpenAlex → Xếp hạng → AI sàng lọc
→ Người duyệt (Accept / Reject / Override) → Confirmed Corpus
→ Tóm tắt + Hỏi đáp → Bản nháp → Phê duyệt → Xuất file
```

Confirmed Corpus là điểm chốt: tóm tắt, hỏi đáp và sinh bản nháp chỉ được dùng
các bài đã qua người duyệt.

## 3. Những chỗ dễ nhầm

### Xếp hạng khác sàng lọc

|             | Xếp hạng   | Sàng lọc                               |
| ----------- | ---------- | -------------------------------------- |
| Dùng LLM    | Không      | Có                                     |
| Kết quả     | Điểm 0–100 | 1 trong 4 nhãn, kèm lý do và trích dẫn |
| Tự loại bài | Không      | Không, chỉ đề xuất                     |

Điểm xếp hạng = 0.45 × Semantic (TF-IDF) + 0.25 × Keyword (BM25)

- 0.20 × Methodology + 0.10 × Recency. Bài thiếu abstract thì không bịa điểm:
  các thành phần không tính được bị bỏ ra và trọng số được chuẩn hóa lại.

### Lỗi kỹ thuật khác nhãn nghiệp vụ

Bốn nhãn là Relevant, Partially Relevant, Not Relevant, Insufficient Evidence.
Nếu LLM timeout hoặc trả sai schema thì trạng thái là `failed`/`timeout` và bài
chưa có nhãn. "Insufficient Evidence" là kết luận về dữ liệu của bài báo, không
phải là cách che lỗi hệ thống.

## 4. Chống bịa thông tin

- **Hỏi đáp (RAG):** abstract được cắt theo câu và truy xuất theo từ khóa, không
  dùng vector DB. Không có bằng chứng phù hợp thì trả `no_matching_evidence`.
- **Bản nháp:** từng claim được gắn với bài nguồn. Một LLM judge kiểm tra thêm
  xem bằng chứng có thật sự hỗ trợ claim không.
- **Phê duyệt:** còn claim `unsupported` thì không duyệt được. Claim bị người
  dùng sửa tay cũng thành `unsupported` cho đến khi được kiểm tra lại.
- **Xuất file:** nội dung hoặc tập bài đã đổi sau khi duyệt thì phải duyệt lại.
- **Đầu vào:** có lớp chặn prompt injection cơ bản bằng regex.

## 5. Giới hạn hiện tại

- Chỉ dùng metadata và abstract, không đọc toàn văn PDF.
- Chỉ một nguồn tìm kiếm là OpenAlex.
- Quota LLM miễn phí thấp, hết quota thì các bước dùng AI báo lỗi.
- Nếu LLM judge bị lỗi thì claim giữ nguyên mức đánh giá cũ, nghĩa là lớp kiểm
  tra này không phải lúc nào cũng chạy.

## 6. Kết quả chạy thử ngày 08/12/2026

Chạy bằng script gọi API (không kiểm tra giao diện), commit `8ceef22`, database
tạm, OpenAlex `live`, LLM qua OpenRouter. Response thô:
[manual-run-2026-12-08.json](../eval/results/manual-run-2026-12-08.json).

| Ca | Nội dung | Kết quả quan sát được |
|---|---|---|
| MT-06 | Đăng ký, đăng xuất, đăng nhập | Đạt. Token cũ bị từ chối (401), sai mật khẩu trả 401 |
| MT-07 | User B truy cập session của user A | Đạt. Cả 3 đường dẫn trả 404, danh sách của B rỗng |
| MT-08 | Lọc theo năm và tác giả | Đạt. Lọc 2023–2024 có 7097 kết quả, bỏ lọc là 52996 |
| MT-12 | Sàng lọc AI và quyết định của người | Đạt. Có nhãn, lý do, trích dẫn; quyết định còn sau khi tải lại |
| MT-13 | Hỏi đáp trong phạm vi corpus | Đạt. Trích dẫn đúng bài trong corpus |
| MT-14 | Khởi động lại backend | Đạt. Giữ đủ 2 bài, thêm lại không bị trùng |
| MT-15 | Vượt giới hạn đăng nhập | Đạt. Lần thứ 11 trả 429 kèm `Retry-After: 60` |

MT-09 đến MT-11 được chạy sau đó trên giao diện, xem bảng dưới.

### MT-09 đến MT-11 (giao diện)

Chạy tự động bằng Playwright trên Chrome headless, commit `74b3fbe`, một truy vấn
"retrieval augmented generation hallucination" lấy 50 kết quả.
[Kết quả và ảnh chụp](../eval/results/manual-ui-2026-12-08/).

| Ca | Nội dung | Kết quả quan sát được |
|---|---|---|
| MT-09 | Sắp xếp theo hạng venue | Đạt. Thứ tự: 9 bài A*, 3 bài Q1, 37 `unranked`, 1 `unknown` |
| MT-10 | Open access / Closed access trước | Đạt. 43 bài open, 7 bài closed đổi chỗ đúng, luôn đủ 50 |
| MT-11 | Xem trước PDF và link nguồn | Đạt. 34 bài có PDF có nút xem trước, 16 bài còn lại không có |

- MT-10 chưa kiểm tra được ý "`unknown` nằm cuối" vì mẫu không có bài nào như vậy.
- MT-11 chỉ mở thử một PDF và một link nguồn; các link còn lại mới so địa chỉ.
- Khi ghép thẻ trên giao diện với dữ liệu, không thể chỉ dựa vào tiêu đề vì kết
  quả OpenAlex có bài trùng tiêu đề.
- Sau khi pull code mới phải chạy lại `pnpm install`, nếu không frontend trắng
  trang do thiếu gói `@animate-ui`.

### Điểm cần xem thêm

Hỏi cùng một ý bằng tiếng Anh và tiếng Việt trên cùng một bài trong corpus:

- Tiếng Anh: `insufficient_evidence`, câu trả lời nói rõ abstract không giải
  thích cơ chế.
- Tiếng Việt: `sufficient_evidence`, dùng cùng hai đoạn trích nhưng không nêu
  hạn chế đó.

#### Chạy lặp lại để kiểm tra

Mỗi câu hỏi thêm 5 lần trên cùng một corpus gồm một bài (`W4401042735`), commit
`f4c8b7e`. [Response thô](../eval/results/rag-en-vi-2026-12-08.json).

| Câu hỏi | `insufficient_evidence` | `sufficient_evidence` | `failed` (429) |
|---|---|---|---|
| Tiếng Anh | 3 | 0 | 2 |
| Tiếng Việt | 0 | 3 | 2 |

Nhận xét:

- Các lượt thành công đều dùng cùng hai đoạn trích, nhưng trạng thái khác nhau
  theo câu hỏi. Vậy chênh lệch lặp lại được, khó coi là ngẫu nhiên một lần.
- Chưa tách được nguyên nhân là ngôn ngữ hay cách đặt câu: câu tiếng Việt có
  thêm "mô hình ngôn ngữ", không phải bản dịch sát từng chữ của câu tiếng Anh.
- Abstract chỉ nói RAG làm giảm ảo giác, không giải thích cơ chế. Câu hỏi là
  "bằng cách nào" nên `insufficient_evidence` có vẻ đúng hơn.
- Khi LLM trả 429, hệ thống báo `failed` chứ không bịa câu trả lời, đúng thiết kế.

## 7. Ngày 09/12/2026: cặp câu hỏi Anh–Việt dịch sát

Cùng bài `W4401042735`, commit `418e15f`, mỗi câu hỏi 2 lần.
[Response thô](../eval/results/rag-pairs-2026-12-09.json). Điểm truy xuất được
tính riêng bằng `keyword_retrieve`, không gọi LLM.

| Câu hỏi | Mong đợi | Tiếng Anh (lần 1, lần 2) | Tiếng Việt (lần 1, lần 2) | Điểm truy xuất cao nhất Anh / Việt |
|---|---|---|---|---|
| Q1: RAG giảm ảo giác bằng cách nào? | insufficient | failed, insufficient | **sufficient**, insufficient | 0.600 / 0.125 |
| Q2: RAG có làm giảm ảo giác không? | sufficient | failed, sufficient | sufficient, sufficient | 0.750 / 0.143 |
| Q3: Độ chính xác bao nhiêu phần trăm? | insufficient | insufficient, insufficient | **no_matching**, **no_matching** | 0.167 / không có |

(`failed` là lỗi 429 của nhà cung cấp LLM.)

### Sửa lại nhận xét của mục 6

Mục 6 cho rằng chênh lệch trạng thái giữa hai ngôn ngữ lặp lại được. Với câu
dịch sát, Q1 tiếng Việt ra cả `sufficient` lẫn `insufficient`. Vậy LLM chấm
trạng thái không ổn định với loại câu "bằng cách nào", và chưa đủ cơ sở để nói
nguyên nhân là ngôn ngữ.

### Vấn đề rõ hơn: truy xuất với câu hỏi tiếng Việt

Abstract bằng tiếng Anh, truy xuất theo từ khóa, nên câu tiếng Việt chỉ khớp
nhờ từ tiếng Anh lẫn trong câu (ở đây là "RAG"). Q3 tiếng Việt không có từ nào
như vậy nên không lấy được đoạn trích. Người dùng nhận "không tìm thấy bằng
chứng" dù corpus có bài liên quan.

Hướng có thể thử: chuyển câu hỏi sang từ khóa tiếng Anh trước khi truy xuất,
tương tự bước tiền xử lý đang có ở chức năng tìm kiếm (`query_preprocess`).

Giới hạn của lần thử: một bài báo, ba câu hỏi, mỗi câu hai lần.

## 8. Đo bước truy xuất offline (09/12/2026)

Không gọi LLM. Dùng `keyword_retrieve` trong
[rag_service.py](../src/services/rag_service.py) trên 27 bài (71 đoạn) của truy
vấn "retrieval augmented generation hallucination", commit `9e7f376`. Tám cặp
câu hỏi Anh–Việt dịch sát nghĩa.
[Số liệu](../eval/results/rag-retrieval-offline-2026-12-09.json).

| | Tiếng Anh | Tiếng Việt |
|---|---|---|
| Số câu truy xuất được ít nhất một đoạn | 8/8 | 2/8 |
| Số câu không lấy được đoạn nào | 0 | 6 |

Hai câu tiếng Việt lấy được đoạn đều chứa thuật ngữ tiếng Anh ("Retrieval
augmented generation", "RAG"). Ở cả hai câu đó điểm cũng thấp hơn bản tiếng
Anh (0.6 so với 0.75, và 0.125 so với 0.6).

### Ba nguyên nhân nhìn thấy trong code

1. **So khớp từ tiếng Anh với từ tiếng Việt.** Abstract bằng tiếng Anh nên câu
   tiếng Việt thuần không có từ nào trùng.
2. **Stop word tiếng Việt viết không dấu** (`la`, `cua`, `va`...). Câu thật có
   dấu (`là`, `của`, `và`) nên không bị loại. Thử một câu tiếng Việt thì "là",
   "của", "và" vẫn còn trong danh sách từ khóa.
3. **Khớp đúng từng chữ, không xử lý số nhiều.** Với cùng một đoạn, truy vấn
   "hallucination" được điểm 1.0 còn "hallucinations" không trúng đoạn nào.
   `ranking_service.py` đã xử lý số nhiều và có stop word tiếng Việt có dấu,
   nên hai module đang xử lý văn bản theo hai cách khác nhau.

### Phạm vi ảnh hưởng, cần thận trọng

- Giao diện không gọi `/rag` trực tiếp mà đi qua agent (xem `QaView.tsx`). Agent
  tự viết lại câu truy vấn khi gọi tool `search_knowledge`, và tool có thêm 2
  tầng dự phòng (TF-IDF, rồi trả vài đoạn đầu corpus).
- Vì vậy lỗi ở trên chắc chắn đúng với endpoint `/rag` (dùng cho eval và API),
  còn với người dùng giao diện thì **chưa kiểm chứng**. Chưa biết agent truyền
  vào tool từ khóa tiếng Anh hay giữ nguyên tiếng Việt.
- Comment trong `knowledge.py` gọi bước đầu là "BM25-like", nhưng hàm thực tế
  chỉ đếm tỉ lệ từ trùng, không có trọng số IDF.

### Việc có thể làm tiếp

- Đo cùng 8 câu hỏi qua `/chat` để xem agent xử lý câu tiếng Việt thế nào
  (cần quota LLM).
- Bỏ dấu và chuẩn hóa số nhiều cho `keyword_retrieve`, dùng chung bộ stop word
  với `ranking_service`. Có thể kiểm thử hoàn toàn offline.

## 9. Gọi thẳng tool `search_knowledge` với câu tiếng Việt (11/12/2026)

Commit `6a24248`. Không gọi LLM. [Số liệu](../eval/results/search-knowledge-direct-2026-12-11.json).

### Việc chưa làm được

Mục 8 để ngỏ câu hỏi: khi người dùng hỏi tiếng Việt, agent truyền vào tool từ
khóa tiếng Anh hay tiếng Việt? Hôm nay thử đo qua `/chat` nhưng quota LLM đã hết:
toàn bộ lượt screening và `/chat` đều trả 429, API trả 502 chứ không bịa kết
quả. Câu hỏi đó **vẫn chưa có đáp án**.

### Việc làm thay: kiểm tra trường hợp xấu nhất

Giả sử agent giữ nguyên câu tiếng Việt khi gọi tool. Mình gọi thẳng tool với 6
cặp câu hỏi Anh–Việt dịch sát nghĩa, trên corpus 15 bài.

| | Tiếng Anh | Tiếng Việt |
|---|---|---|
| Tầng 1 (khớp từ khóa) trả được đoạn | 6/6 | 0/6 |
| Rơi xuống tầng 3 `NO_DIRECT_MATCH` | 0 | 6/6 |

- Tầng 2 (TF-IDF) không cứu được: nó cũng so khớp từ, nên câu tiếng Việt vẫn
  không có từ nào trùng với abstract tiếng Anh.
- Tầng 3 trả **cùng 3 đoạn đầu của corpus cho cả 6 câu hỏi**, bất kể câu hỏi là
  gì. Đoạn trả về được gắn nhãn "không khớp trực tiếp" nên không bịa, nhưng
  agent chỉ nhận được 3 đoạn không liên quan gì đến câu hỏi.

### Nhận định

- Nếu agent dịch câu hỏi sang tiếng Anh trước khi gọi tool, vấn đề gần như không
  xuất hiện với người dùng. Nếu không, mọi câu hỏi tiếng Việt thuần sẽ chỉ nhận
  được câu trả lời kiểu "corpus không nói trực tiếp về điều này".
- Docstring của `search_openalex` có dặn agent đổi sang từ khóa tiếng Anh,
  nhưng docstring của `search_knowledge` thì không. Đây là chỗ nên xem xét.
- Hạn chế: 6 câu hỏi, một corpus, và chưa đo qua agent thật.

### Việc tiếp theo

1. Khi quota LLM có lại, chạy 4–6 câu tiếng Việt qua `/chat` và ghi lại tham số
   `query` mà agent truyền vào tool (script đã có sẵn cách ghi log này).
2. Sửa `keyword_retrieve` (bỏ dấu, chuẩn hóa số nhiều) và thêm test offline.

## 10. Chạy bộ test offline và đánh giá (12/12/2026)

Commit `ed59f71`, `APP_ENV=test`, Python của venv local.

### Kết quả

| Bước | Kết quả |
|---|---|
| `ruff check src/ tests/` | Sạch |
| `pytest tests/` lần đầu | 342 đạt, **3 lỗi** |
| `pytest tests/` sau khi cài gói thiếu | **345 đạt**, 0 lỗi, khoảng 54 giây |

### 3 lỗi ban đầu

Cả ba nằm trong `tests/test_metrics_auth.py` và cùng báo 404 ở `/metrics`.
Nguyên nhân là `prometheus-client` và `prometheus-fastapi-instrumentator` có
trong `requirements.txt` nhưng chưa cài trong venv local. `observability.py`
bỏ qua route `/metrics` khi thiếu gói (ghi log cảnh báo, không báo lỗi).
Cài hai gói đó thì cả ba test đạt. Đây là lệch môi trường, không phải lỗi code.

Điểm đáng lưu ý: ứng dụng im lặng bỏ qua `/metrics` khi thiếu gói. Nó là chủ ý
("fail-safe" theo comment trong `main.py`), nhưng ở môi trường production nghĩa
là có thể mất giám sát mà không ai biết nếu bản build thiếu gói. Test hiện đang
đóng vai trò phát hiện việc đó.

### Độ phủ

Số test nhiều nhất nằm ở guardrails và an toàn (44 + 14), xếp hạng (32 + 10),
độ tin cậy (25 + 12), workflow tool của agent (23) và xác thực (20).

Khoảng trống tìm thấy: **không có test nào gọi `keyword_retrieve`** (kiểm tra
bằng tìm kiếm trong `tests/`). Đây chính là hàm gây ra các lỗi ở mục 8 và 9
(stop word tiếng Việt không dấu, không xử lý số nhiều). Mọi test hiện có đều
đạt nên bộ test không phát hiện được những lỗi này.

### Việc chưa làm được

Đo `/chat` với câu hỏi tiếng Việt lần nữa thất bại: quota LLM vẫn hết, API trả
502 cho cả 4 câu. Kết luận của mục 9 về việc agent truyền từ khóa gì vào tool
vẫn chưa có dữ liệu.

### Việc tiếp theo

1. ~~Viết test cho `keyword_retrieve`~~ Đã làm (`73584ce`): 8 test mô tả hành vi
   hiện tại, 2 test `xfail(strict=True)` cho lỗi số nhiều và stop word có dấu.
   Khi sửa `keyword_retrieve` chỉ cần bỏ đánh dấu `xfail` ở hai test đó.
2. Thêm bước kiểm tra gói quan sát vào quy trình build, để thiếu
   `prometheus-client` làm hỏng build thay vì chỉ tắt `/metrics`.

## 11. Tổng hợp tình trạng các việc còn mở (12/12/2026)

| Việc | Trạng thái | Cần gì để tiếp tục |
|---|---|---|
| MT-01 đến MT-15 | Đã có kết quả cho cả 15 ca (7 ca ở mức API, 3 ca giao diện tự động) | Tự bấm lại trên giao diện để có bằng chứng thủ công |
| `unknown` nằm cuối khi sắp xếp truy cập (MT-10) | Chưa kiểm tra | Cần một truy vấn trả về bài có trạng thái truy cập `unknown` |
| Lỗi truy xuất tiếng Việt (mục 8, 9) | Đã có test `xfail`, chưa sửa | Sửa `keyword_retrieve`, nên làm trên nhánh riêng và mở PR |
| Agent truyền từ khóa nào vào `search_knowledge` | Chưa có dữ liệu | Quota LLM có lại, rồi chạy 4–6 câu tiếng Việt qua `/chat` |
| Chênh lệch trạng thái RAG Anh–Việt (mục 6, 7) | Chưa rõ nguyên nhân | Chạy lặp lại sau khi quota có lại, nhiều bài hơn |
| `/metrics` im lặng bị bỏ khi thiếu gói (mục 10) | Chỉ ghi nhận | Trao đổi với nhóm có muốn làm build fail không |

