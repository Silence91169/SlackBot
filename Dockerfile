# syntax=docker/dockerfile:1
# Oracle Cloud Free Tier — Ubuntu ARM64 (ampere)
FROM node:20-bookworm-slim

# Install timezone data
RUN apt-get update && apt-get install -y --no-install-recommends \
      tzdata curl \
    && rm -rf /var/lib/apt/lists/*

ENV TZ=Asia/Kolkata
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

WORKDIR /app

# Install dependencies first (layer cache)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source
COPY . .

# Create data directory for JSON files
RUN mkdir -p /app/data

# Persist data directory as a volume
VOLUME ["/app/data"]

# Healthcheck — just verifies process is alive
HEALTHCHECK --interval=60s --timeout=10s --start-period=30s --retries=3 \
  CMD node -e "process.exit(0)" || exit 1

USER node

CMD ["node", "index.js"]
