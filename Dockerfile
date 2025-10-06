FROM node:20-bullseye-slim

# Install minimal dependencies for headless Chromium
RUN apt-get update && apt-get install -y \
  ca-certificates \
  fonts-liberation \
  libnss3 \
  libx11-xcb1 \
  libxcomposite1 \
  libxdamage1 \
  libxrandr2 \
  libatk1.0-0 \
  libatk-bridge2.0-0 \
  libcups2 \
  libgbm1 \
  libasound2 \
  libxss1 \
  libxshmfence1 \
  wget \
  gnupg \
  --no-install-recommends && rm -rf /var/lib/apt/lists/*

# (Optional) install Chromium from Debian repos
RUN apt-get update && apt-get install -y chromium \
  --no-install-recommends && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

ENV STORAGE_DIR=/data
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 3000
CMD ["node", "index.js"]
