# ---- Stage 1: Build ----
FROM python:3.11-slim AS builder

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ---- Stage 2: Production ----
FROM python:3.11-slim

WORKDIR /app

# Copy installed dependencies
COPY --from=builder /install /usr/local

# Create non-root application user
RUN useradd -m appuser

# Copy application code
COPY . .

# Create data directory
RUN mkdir -p /app/data

# Railway mounts the persistent Volume at /app/data.
# Prepare its permissions at container startup, then run as appuser.
EXPOSE 8080

CMD ["sh", "-c", "mkdir -p /app/data && chown -R appuser:appuser /app/data && exec su -s /bin/sh appuser -c \"exec python -m uvicorn src.main:app --host 0.0.0.0 --port ${PORT:-8080}\""]
