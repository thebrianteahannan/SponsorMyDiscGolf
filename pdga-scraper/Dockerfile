FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    chromium \
    fonts-liberation \
    xvfb \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json server.js scrape.js parse.js parsePoints.js careerStats.js points.js pointsBackfill.js fetchPage.js ./

ENV PORT=4310
ENV CHROME_PATH=/usr/bin/chromium
ENV DISPLAY=:99

EXPOSE 4310
CMD ["node", "server.js"]
