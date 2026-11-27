# Stage 1: Build the React frontend
FROM node:22-bookworm-slim AS web-builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY web ./web
RUN npm run build

# Stage 2: Production runtime environment with Node.js, Python, and FFmpeg
FROM node:22-bookworm-slim AS runner
WORKDIR /app

# Install system dependencies: Python 3, FFmpeg (with libass), system fonts for subtitle rendering, and curl for healthchecks
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    ffmpeg \
    fonts-liberation \
    fonts-dejavu-core \
    fontconfig \
    curl \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Verify FFmpeg has libass support
RUN ffmpeg -filters | grep -w ass

# Setup Python virtual environment and install ML/transcription workers
COPY workers/requirements.txt ./workers/requirements.txt
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir --upgrade pip \
  && /app/.venv/bin/pip install --no-cache-dir -r workers/requirements.txt

# Install Node.js production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source and assets
COPY server ./server
COPY presets ./presets
COPY workers ./workers
COPY scripts ./scripts
COPY assets ./assets
COPY --from=web-builder /app/web/dist ./web/dist

# Create persistent runtime data directories
RUN mkdir -p /app/work /app/.cache

# Runtime environment settings
ENV NODE_ENV=production \
    PORT=5173 \
    HOST=0.0.0.0 \
    ALLOW_REMOTE_HOST=1 \
    CLIP_PYTHON=/app/.venv/bin/python

EXPOSE 5173

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:5173/api/jobs || exit 1

CMD ["npm", "start"]
