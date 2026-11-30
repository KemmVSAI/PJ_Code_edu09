
# # ---- Stage 1: Build ----
# FROM python:3.11-slim AS builder

# WORKDIR /app

# COPY requirements.txt .

# # Install dependencies into a shared location
# RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# # ---- Stage 2: Production ----
# FROM python:3.11-slim

# WORKDIR /app

# # Copy installed dependencies
# COPY --from=builder /install /usr/local

# # Security: run as non-root user
# RUN useradd -m appuser

# # Copy application code
# COPY . .

# # Create data directory with correct ownership
# RUN mkdir -p /app/data && chown -R appuser:appuser /app

# USER appuser

# EXPOSE 8000

# HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
#     CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

# CMD ["python", "-m", "uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]


# ---- Stage 1: Build ----

FROM python:3.11-slim AS builder

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ---- Stage 2: Production ----
FROM python:3.11-slim

WORKDIR /app

COPY --from=builder /install /usr/local

RUN useradd -m appuser

COPY . .

# Prepare data directory
RUN mkdir -p /app/data && chown -R appuser:appuser /app

# Startup script runs as root to prepare the mounted volume
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]

EXPOSE 8000

CMD ["sh", "-c", "python -m uvicorn src.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
