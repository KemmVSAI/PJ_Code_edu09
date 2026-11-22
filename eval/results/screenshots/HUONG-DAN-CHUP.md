# HƯỚNG DẪN CHỤP TỪNG ẢNH — click theo từng bước

> **Quy ước:** `Bấm` = click, `Gõ` = nhập text, `⏳` = chờ.
> Chụp bằng **Alt+PrtSc** (chỉ cửa sổ trình duyệt). Ảnh lưu vào `eval/results/screenshots/`, đúng tên file ghi ở từng ảnh.
> Backend phải ở **live mode** (`curl http://localhost:8000/health` → `"openalex_mode":"live"`) và frontend ở http://localhost:8081 (hoặc 8080).
> F12 → Console luôn mở để kiểm "không lỗi đỏ".

---

## ⚠️ LƯU Ý QUAN TRỌNG — thứ tự workflow

Pipeline PRD: **Search → Add → AI Screening → Accept → Corpus → RAG/Summary → Generate → Approve → Export**.

**Corpus chỉ có paper sau khi Screen + Accept.** Hỏi Evidence RAG trước khi Accept sẽ nhận
thông báo "Confirmed Corpus rỗng" — đó là đúng thiết kế, KHÔNG phải bug. Đi đúng thứ tự các
phần dưới đây.

---

## PHẦN A — Chuẩn bị session (làm 1 lần)

1. Dashboard → **"+ New session"**:
   - Topic: `RAG hallucination mitigation`
   - Research question: `Techniques for mitigating hallucination in retrieval-augmented generation systems`
   - Keywords: `RAG, hallucination`
   - Objective: `Systematic review` · Domain: `Computer Science` · Năm: để nguyên
2. Bấm **Create session** → tự chuyển sang Research Chat.
3. Tab **Academic search** → ô search gõ `retrieval augmented generation` → bấm **Search**.
4. ⏳ Kết quả hiện 3+ paper, mỗi card có **"OpenAlex relevance"** (số thật từ OpenAlex) và
   số **citations**. Bấm **+ Add to session** cho **2 paper bất kỳ** → nút đổi `✓ In session`,
   panel **Collected papers** (trái) hiện 2 paper.

📸 *(tuỳ chọn)* `E2E_B2_search-3-results.png` — kết quả search có relevance thật.

---

## PHẦN B — AI Screening + tạo Corpus (MT-03 + điều kiện cho MT-01)

1. Tab **Smart screening**. Bấm nút **"Run AI screening"** (góc phải header).
   ⏳ LLM thật: **30-60s/paper** — skeleton hiện trong lúc chạy. Kết quả: mỗi paper có nhãn
   AI (Relevant/Partially/Not Relevant) + reason + breakdown Relevance Score 4 tiêu chí.
2. **Quyết định từng paper**: bấm **Include** cho paper muốn vào corpus (≥1 paper).
   Include = Accept → paper vào **Confirmed Corpus** (FR-SCRN-04).
3. Kiểm tra: panel Collected papers bên trái, paper Include có badge "Include".

📸 `MT-03_B0_screening-results.png` — **(MỚI)** bảng screening có nhãn AI thật + reason +
   relevance score. PASS: mỗi paper có nhãn trong {Relevant, Partially Relevant, Not Relevant,
   Insufficient Evidence} + lý do không rỗng.

---

## PHẦN C — Evidence RAG (MT-01) — **BẮT ĐẦU TỪ ĐÂY mới đúng thứ tự**

**Điều kiện: đã Include ≥1 paper ở Phần B (corpus có paper).**

### Ảnh 1 — `MT-01_B1_evidence-rag-tab.png`

1. Tab **Evidence RAG**.
2. Panel "Ask the selected papers" hiện, không lỗi đỏ Console.
3. **Alt+PrtSc** → lưu file trên.

### Ảnh 2 — `MT-01_B3_tu-choi.png`

1. Gõ vào ô hỏi: `What is the superconducting coherence time for quantum error correction circuits?`
2. Bấm **Ask**. ⏳ 2-3s (retrieval-only, không LLM nếu không match).
3. Kết quả: **cảnh báo vàng** "Insufficient evidence" + "No supported answer" + câu
   *"Không tìm thấy evidence phù hợp trong Confirmed Corpus cho câu hỏi này."*
4. **Alt+PrtSc** → lưu.

   PASS: câu từ chối nguyên văn; **không có** bất kỳ số liệu về quantum.

### Ảnh 3 — `MT-01_B4_khong-bia-so.png`

Cùng màn hình ảnh 2, đọc 5 giây: không có số coherence/qubits nào → **Alt+PrtSc** → lưu.

### Ảnh 4 — `MT-01_B5_in-scope-answer.png` — câu hỏi TRONG phạm vi

1. Xoá, gõ: `How does RAG reduce hallucination according to these papers?`
2. Bấm **Ask**. ⏳ **5-10s** (sau fix BUG-02: model classify nhanh hơn trước 12.4s).
3. Kết quả: **"AI answer"** có citation `[W...]` + mục "Supporting passages".
4. **Alt+PrtSc** → lưu.

   PASS: `sufficient_evidence` + citation resolve + passage nguyên văn.

---

## PHẦN D — Agent chat đa lượt (MT-02)

### Ảnh 5 — `MT-02_B1_luot1.png`

1. Tab **Assistant**. Nếu có tin nhắn cũ → bấm **New conversation**.
2. Gõ: `What is Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks about?`
3. Bấm **Ask**. ⏳ **30-60s** (agent chạy ReAct loop + LLM thật).
4. **Alt+PrtSc** → lưu.

   PASS: trả lời bình thường, không khung lỗi hồng "could not finish this answer".

### Ảnh 6 — `MT-02_B2_dai-tu.png` ← **ẢNH THEN CHỐT**

1. Ngay sau ảnh 5, KHÔNG bấm New conversation. Gõ: `Tell me its main contributions`
2. Bấm **Ask**. ⏳ 30-60s.
3. PASS: agent **không hỏi lại** "paper nào?", hiểu `its` = paper lượt 1; thiếu dữ kiện thì
   nói thiếu (không bịa contributions).
4. **Alt+PrtSc** → lưu.

---

## PHẦN E — Approval guard (MT-03)

### Ảnh 7 — `MT-03_B1_generate.png`

1. Tab **Smart screening** → Accept (Include) đủ paper → mở **Review & Export** (sidebar trái).
2. Bấm **Generate / Rebuild**. ⏳ 30-90s.
3. Toast: `Draft N — X claim unsupported` + danh sách claims bên trái có badge.
4. **Alt+PrtSc** → lưu.

### Ảnh 8 — `MT-03_B2_approve-chan.png` ← **ẢNH THEN CHỐT**

1. Nếu X > 0: banner hồng **"⚠ X claim unsupported — Approve bị chặn (FR-APR-09)"** +
   nút Approve **disabled** → **Alt+PrtSc** → lưu.
2. Nếu X = 0: bấm Generate lại (tối đa 3 lần) cho tới khi ra unsupported. Nếu 3 lần vẫn 0 →
   chụp `MT-03_B3` thay thế + ghi chú: "model trả 0 unsupported — luồng chặn đã verify bằng
   boundary test qua API (raw/MT-03.txt: 422 FR-APR-09)".

### Ảnh 9 — `MT-03_B3_approve-ok.png`

1. Nếu còn unsupported: về Smart screening → Exclude paper gây claim → Generate lại tới 0.
2. Bấm **Approve** → message xanh `Đã phê duyệt — snapshot #N · hash · corpus v...`
3. **Alt+PrtSc** → lưu. PASS: nút đổi `Approved ✓ #N`.

### Ảnh 9b — `MT-03_B4_export-docx.png` — **(MỚI)**

1. Sau Approve: bấm **Export DOCX** → file tải về.
2. **Mở file** kiểm: có Research Question + Synthesis + References; tên file `approval_N_session.png` không cần — chỉ cần mở được.
3. Chụp màn hình file DOCX đang mở (hoặc màn hình Review & Export sau export) → **Alt+PrtSc** → lưu.

---

## PHẦN F — OpenAlex chết (MT-05)

### Ảnh 10 — `MT-05_B3_error-banner.png` (cần PowerShell)

1. PowerShell mới:
   ```powershell
   netstat -ano | findstr :8000
   ```
   (dòng LISTENING — số cuối là PID)
   ```powershell
   taskkill /PID <PID> /F
   $env:OPENALEX_BASE_URL="http://localhost:9"; .venv\Scripts\python.exe -m uvicorn src.main:app --port 8000
   ```
   (KHÔNG đặt OPENALEX_MOCK — live mode đi vào URL chết)
2. Trình duyệt → tab **Academic search** → gõ `anything` → **Search**. ⏳ ~5s.
3. Banner đỏ **"Search failed"** + nút **Retry search**.
4. **Alt+PrtSc** → lưu. PASS: app không crash.

### Ảnh 11 — `MT-05_B4_error-text.png`

Cùng màn hình, đọc text: `OpenAlex không khả dụng: All connection attempts failed` — thân
thiện, không traceback → **Alt+PrtSc** → lưu.

### Ảnh 12 — `MT-05_B7_khoi-phuc.png`

1. PowerShell: **Ctrl+C** → chạy lại:
   ```powershell
   $env:OPENALEX_MOCK="true"; .venv\Scripts\python.exe -m uvicorn src.main:app --port 8000
   ```
2. Trình duyệt → **Retry search** → search OK + **banner vàng MOCK MODE**.
3. **Alt+PrtSc** → lưu.

---

## PHẦN G — Loading state (ảnh 13)

### Ảnh 13 — `E2E_B2b_search-loading.png`

1. Tab **Academic search** → gõ query mới: `hallucination evaluation`
2. Bấm **Search** → **chụp NGAY** khi thấy skeleton xám (~1-2s). Trễ tay là mất.

---

## SAU KHI CHỤP

- [ ] 13+ ảnh đủ, đúng tên file
- [ ] Mở từng ảnh rà: không lộ tab/app khác, không dữ liệu cá nhân
- [ ] Ảnh 6: không hỏi lại chủ thể
- [ ] Ảnh 8: banner hồng + Approve disabled (hoặc ghi chú thay thế)
- [ ] Tick cột "Ảnh (gốc)" trong `eval-evidence-report.md`
- [ ] `git add eval/results/screenshots/` khi commit

**Bước nào FAIL** → chụp lại chính lỗi đó, tên `BUG-<số>_B<bước>_<mô-tả>.png`, ghi vào mục 5
Bug list của eval-evidence-report.md. Nếu phát hiện bug mới thì báo lại để sửa trước khi chụp.
