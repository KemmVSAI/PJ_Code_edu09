# Architecture Diagram

## System Overview — LitReview Agent MVP

```mermaid
graph TB
    User([Researcher / Reviewer]) --> FE["Frontend SPA<br/>React 18 + Vite + TS<br/>(frontendvip/, port 8080)"]
    FE -->|REST JSON /api/v1| BE["FastAPI Backend<br/>(src/api/routes.py, port 8000)"]

    subgraph "Backend — 2 đường xử lý"
        direction TB
        subgraph Pipeline["Research Pipeline (chính)"]
            SEARCH["OpenAlex Service<br/>src/services/openalex.py"] --> RANK["Paper Ranking<br/>ranking_service.py<br/>(TF-IDF + BM25, 0 LLM)"]
            RANK --> SCREEN["AI Screening<br/>screening.py (LLM)"]
            SCREEN --> REVIEW["Human Review<br/>Accept/Reject/Override"]
            REVIEW --> CORPUS[("Confirmed Corpus")]
            CORPUS --> SUMMARY["Summary 5 trường<br/>summary_service.py (LLM)"]
            CORPUS --> RAG["Evidence RAG<br/>rag_service.py (LLM)"]
            CORPUS --> GEN["Generator<br/>generator_service.py (LLM)"]
            GEN --> DRAFT["Draft + Claims"]
            DRAFT --> APPROVE["Approval Snapshot<br/>(hash + corpus_version)"]
            APPROVE --> DOCX["DOCX Export<br/>docx_service.py (python-docx)"]
        end
        subgraph AgentChat["Agent Chat (phụ)"]
            CHAT["/chat + /chat/resume<br/>LangGraph ReAct harness"]
        end
    end

    BE --> STORE[("SQLite WAL<br/>session_store.py<br/>mọi query theo<br/>(session_id, paper_id)")]
    SCREEN --> LLM["LLM Provider<br/>(Gemini/OpenRouter/OpenAI-compatible)<br/>cascade: classify / generate / judge<br/>key rotation CSV"]
    SUMMARY --> LLM
    RAG --> LLM
    GEN --> LLM
    CHAT --> LLM
    SEARCH --> OA["OpenAlex API<br/>(metadata + abstract<br/>công khai)"]
```

## Data flow — user flow chính (Gate 2 MVP)

```mermaid
flowchart TD
    A["1. Tạo Research Session<br/>POST /sessions (Research Question)"] --> B["2. Search OpenAlex<br/>POST /search → kết quả + Paper Ranking<br/>POST /rank (0–100, sắp xếp)"]
    B --> C["3. Thêm Working Set<br/>POST /sessions/papers"]
    C --> D["4. AI Screening<br/>POST /screen (LLM: nhãn + reason + evidence)"]
    D --> E["5. Human Review<br/>POST /screen/review (Accept/Reject/Override)"]
    E --> F["6. Confirmed Corpus<br/>GET /sessions/{id}/corpus<br/>(corpus_version tăng khi membership đổi)"]
    F --> G["7. Summary / RAG / Matrix<br/>POST /summary · /rag"]
    G --> H["8. Generate Draft<br/>POST /generate (matrix + claims + citations)"]
    H --> I{"Claim unsupported?"}
    I -- "có" --> J["Chặn approval<br/>(FR-APR-09)"]
    I -- "không" --> K["9. Approve<br/>POST /draft/approve (snapshot bất biến)"]
    K --> L["10. Export DOCX<br/>POST /export (chặn nếu stale)"]
    L --> M["DOCX từ Snapshot:<br/>RQ + Synthesis + Matrix + References"]
```

## Component Details

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Frontend | React 18 + Vite + TailwindCSS (`frontendvip/`) | SPA: Dashboard, Research Chat, Draft Editor, Review & Export |
| API client | `frontendvip/client/lib/api.ts` | Điểm duy nhất gọi backend (base `VITE_API_URL`) |
| Backend | FastAPI + Uvicorn | REST API `/api/v1/*` |
| Session store | SQLite WAL (`session_store.py`) | Single source of persistence — session, paper, screening, summary, draft, approval, export |
| Ranking | `ranking_service.py` (pure Python) | TF-IDF cosine + BM25 + recency decay → điểm 0–100, không LLM |
| Screening | `screening.py` + LLM provider | LLM phân loại 4 nhãn + reason + evidence nguyên văn; prompt v2 boundary-calibrated (Macro-F1 0.805) |
| Summary | `summary_service.py` | 5 trường + provenance, not_mentioned khi thiếu |
| RAG | `rag_service.py` | Chunk nguyên văn từ abstract, citation resolve, abstain khi thiếu |
| Generator | `generator_service.py` | Matrix + synthesis draft + claims; unsupported chặn approval |
| Approval/Export | `docx_service.py` (python-docx) | Snapshot bất biến; hash + corpus_version chặn export stale |
| Agent chat | LangGraph 1.x (`agents/graph.py`) | ReAct harness + HITL interrupt cho risky tools |
| LLM | Gemini / OpenRouter / OpenAI-compatible | Cascade router: model rẻ (classify) / mạnh (generate) / judge khác generator; key rotation CSV (429/402 cooldown); NLI check claims (judge) |
| Nguồn dữ liệu | OpenAlex API | Metadata + abstract công khai; `OPENALEX_MOCK=true` cho test không cần network |
| CI | GitHub Actions (self-hosted) | ruff + pytest 283 test (mock provider, không gọi LLM thật) |
| Observability | `src/observability.py` + Prometheus/Grafana/Jaeger | `/metrics` + 4 chỉ số LLM/rate-limit; OTel trace (OTEL_ENABLED); LangSmith env-only |
