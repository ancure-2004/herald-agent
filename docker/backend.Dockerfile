FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install system dependencies including FFmpeg for Demo Build walkthrough recording
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Install backend Python dependencies
COPY backend/pyproject.toml /app/backend/pyproject.toml
COPY backend/app /app/backend/app
COPY backend/mcp_server.py /app/backend/mcp_server.py
COPY backend/mcp_handlers_ops.py /app/backend/mcp_handlers_ops.py
COPY backend/mcp_handlers_write.py /app/backend/mcp_handlers_write.py
COPY backend/mcp_tools.py /app/backend/mcp_tools.py
COPY playbooks /app/playbooks

WORKDIR /app/backend
RUN pip install --upgrade pip \
    && pip install -e . \
    && pip install playwright \
    && playwright install --with-deps chromium

# Create persistent directories for SQLite DB and Demo Build assets
RUN mkdir -p /data /app/backend/demo_assets

ENV HOST=0.0.0.0 \
    PORT=8000 \
    DATABASE_URL=sqlite:////data/personal_os.db

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
    CMD curl -fsS http://localhost:8000/api/v1/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
