# syntax=docker/dockerfile:1
# Oracle Cloud Free Tier — Ubuntu ARM64 (ampere)
FROM node:24-bookworm-slim

# Install timezone data
RUN apt-get update && apt-get install -y --no-install-recommends \
      tzdata \
    && rm -rf /var/lib/apt/lists/*

ENV TZ=Asia/Kolkata
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

WORKDIR /app

# Install dependencies first (layer cache)
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

# Copy source
COPY --chown=node:node . .

# Create data directory for JSON files
RUN mkdir -p /app/data && chown node:node /app/data

# Persist data directory as a volume
VOLUME ["/app/data"]

USER node

CMD ["node", "index.js"]
