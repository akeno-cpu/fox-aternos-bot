FROM ghcr.io/puppeteer/puppeteer:26.3.0

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_IMAGE_CACHE_DIR=/home/pptruser/.cache/puppeteer \
    PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
    PUPPETEER_HEADLESS=true \
    PUPPETEER_DATA_DIR=/data/puppeteer-profile \
    PUPPETEER_TEMP_DIR=/tmp/puppeteer \
    CHROME_CRASH_HANDLER=0 \
    NODE_ENV=production \
    BUILD_ID=deplexo-puppeteer-26.3.0-singleprocess-20261231

WORKDIR /app

USER root
RUN mkdir -p /data/puppeteer-profile /tmp/puppeteer \
    && chown -R pptruser:pptruser /data /tmp/puppeteer

COPY --chown=pptruser:pptruser package.json package-lock.json ./
USER pptruser
RUN npm ci --omit=dev

COPY --chown=pptruser:pptruser . .

CMD ["node", "bot.js"]
