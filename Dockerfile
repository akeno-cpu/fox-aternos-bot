FROM node:20-bookworm-slim

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    PUPPETEER_HEADLESS=true \
    PUPPETEER_DATA_DIR=/data/puppeteer-profile \
    NODE_ENV=production

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        chromium \
        fonts-liberation \
        libnss3 \
        libatk-bridge2.0-0 \
        libdrm2 \
        libxkbcommon0 \
        libgbm1 \
        libasound2 \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/puppeteer-profile \
    && chown -R node:node /data

COPY package*.json ./
RUN npm install --omit=dev

COPY --chown=node:node . .

USER node

CMD ["node", "bot.js"]
