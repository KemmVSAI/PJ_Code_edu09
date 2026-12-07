# Grafana Cloud — Monitoring production Railway (không cần server riêng)

> Bật observability cho deploy production Railway trên **Grafana Cloud free tier**
> (10k metrics series, 50GB logs, dashboard dùng lại 1-1 với local). Bằng chứng
> monitoring production cho tiêu chí Reliability mà không cần chạy server Prometheus/Grafana riêng.

## 0. Tại sao Grafana Cloud

| Cách | Server riêng | Chi phí | Phù hợp |
|---|---|---|---|
| Docker compose local (hiện có) | không cần (chạy local) | 0 | demo local |
| Grafana Cloud + scrape HTTPS | **không cần** | free tier | **production** ✅ |
| Self-host Prometheus + Grafana trên Railway | cần thêm 2 service | ~$5–10/tháng | overkill cho Gate 3 |

Production `/metrics` là HTTPS — hosted Prometheus của Grafana Cloud scrape
trực tiếp được, không cần cài agent vào Railway. Khi Railway đặt biến
`METRICS_BEARER_TOKEN`, scrape job phải mang token đó (mục 2); dev/test không
đặt biến thì `/metrics` public.

## 1. Tạo stack (≈3 phút)

1. Vào <https://grafana.com/products/cloud/> → **Start free** (GitHub login được)
2. Chọn stack name (vd `litreview`) + region gần (ap-southeast)
3. Vào **Connections → Add new connection → Hosted Prometheus** (hoặc "Metrics endpoint")

## 2. Thêm scrape production (≈2 phút)

Trong cấu hình Hosted Prometheus scrape:

| Trường | Giá trị |
|---|---|
| Job name | `litreview-backend-production` |
| Scrape URL / Target | `https://<railway-domain>/metrics` — domain thật xem ở Railway → Service → Settings → Networking (hiện tại `pjcodeedu09-production-c28315b6.up.railway.app`) |
| Scheme | `https` |
| Scrape interval | `30s` |
| Authentication | **Bearer Token** = giá trị biến `METRICS_BEARER_TOKEN` đã đặt trên Railway (Basic auth với password = token cũng được chấp nhận) |

Lưu lại → đợi 1–2 phút → **Explore → Prometheus** → query thử
`up{scrape_job="litreview-railway-prod"}` → phải ra `1`.

> **Tên job thực tế đang chạy:** `litreview-railway-prod` (stack
> `grafanacloud-cosmicgelato3295`). Nếu bạn đặt job name khác khi tạo scrape,
> thay label cho khớp khi query.

> **Auth /metrics (commit `ce35dcb`):** khi Railway đặt biến `METRICS_BEARER_TOKEN`,
> backend trả 401 cho request không mang đúng token (Bearer hoặc Basic password=token)
> — scrape job phải điền cùng giá trị ở trường Authentication. Dev/test không đặt
> biến → `/metrics` vẫn public như cũ. Thiếu/sai token → 401 + log FAILED.

## 3. Import dashboard (≈1 phút)

1. Grafana Cloud → **Dashboards → New → Import**
2. Upload file [observability/grafana-dashboards/litreview-reliability.json](../observability/grafana-dashboards/litreview-reliability.json) (đã dùng local — 10 panels)
3. Chọn datasource = hosted Prometheus của stack → Import
4. Dashboard "System & AI Agent Monitoring" hiện số liệu **production thật**:
   - LLM calls/errors/latency P50-P95 theo task (classify/generate/judge)
   - Rate-limit hits, HTTP rate + P95, 5xx rate

## 4. Bằng chứng nộp bài (ĐÃ LÀM — 08/12)

1. ✅ Chạy [scripts/grafana_warmup.py](../scripts/grafana_warmup.py) tạo traffic
   thật (429 rate-limit + LLM screening) → panels có số liệu
2. ✅ Chụp screenshot dashboard → `eval/results/observability/grafana-cloud/`
   (4 ảnh: scrape status `up=1`, LLM metrics, HTTP metrics, tổng quan)
3. ✅ Ghi vào [gate-3.md](gate-3.md) bảng 4.1 dòng "Grafana Cloud production (08/12)"

## 5. Jaeger production (tuỳ chọn — không làm cũng không mất điểm)

Tracing production cần collector nhận span — 2 lựa chọn:
- **Grafana Cloud Traces** (Tempo): bật trong stack → Railway thêm biến
  `OTEL_ENABLED=true` + `OTEL_EXPORTER_OTLP_ENDPOINT=<tempo-endpoint-của-stack>`
  + credentials (header Basic) — backend đã có sẵn code OTel ([src/observability.py](../src/observability.py) `setup_tracing`)
- Hoặc bỏ qua: LangSmith trace production đã phủ LLM tracing; Jaeger chỉ bổ sung HTTP span

Free tier Grafana Cloud đủ 50GB traces — dư cho pilot.

## 6. Chi phí

| Gói | Miễn phí | Đủ cho |
|---|---|---|
| Grafana Cloud free | 10k series · 50GB logs · 50GB traces | pilot + demo, dư dả |
| Lưu ý | series tăng theo route×method×status (~50 series hiện tại) | không gần ngưỡng |
