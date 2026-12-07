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
