FROM node:20-bookworm-slim

ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer \
    PUPPETEER_HEADLESS=true \
    PUPPETEER_DATA_DIR=/data/puppeteer-profile \
    PUPPETEER_TEMP_DIR=/tmp/puppeteer \
    CHROME_CRASH_HANDLER=0 \
    HOME=/tmp \
    TMPDIR=/tmp/puppeteer \
    NODE_ENV=production

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        fonts-liberation \
        libnss3 \
        libatk-bridge2.0-0 \
        libdrm2 \
        libxkbcommon0 \
        libgbm1 \
        libasound2 \
        ca-certificates \
        libx11-xcb1 \
        libxcomposite1 \
        libxcursor1 \
        libxdamage1 \
        libxi6 \
        libxrandr2 \
        libxss1 \
        libxtst6 \
        wget \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/puppeteer-profile /tmp/puppeteer/crashpad /tmp/.org.chromium.Chromium \
    && chmod 700 /tmp/puppeteer /tmp/puppeteer/crashpad /tmp/.org.chromium.Chromium \
    && chown -R node:node /data /tmp/puppeteer /tmp/.org.chromium.Chromium

ARG BUILD_ID=container-chrome-headless-15eeec1
ENV BUILD_ID=$BUILD_ID

COPY package*.json ./
RUN npm install --omit=dev \
    && npm cache clean --force \
    && npx puppeteer browsers install chrome-headless-shell \
    && find /app/.cache/puppeteer/chrome-headless-shell -type f -name chrome-headless-shell -perm /111 \
    && mkdir -p /app/.cache/puppeteer /tmp/puppeteer/crashpad \
    && chmod -R 700 /tmp/puppeteer \
    && chown -R node:node /app/.cache/puppeteer /tmp/puppeteer \
    && echo "Docker build $BUILD_ID: Chrome Headless Shell installed"

COPY --chown=node:node . .

USER node

CMD ["node", "bot.js"]
