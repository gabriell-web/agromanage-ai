FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --include=dev --no-audit
COPY backend/ ./
RUN npm run build
WORKDIR /app/mobile
COPY mobile/package*.json ./
RUN npm ci --include=dev --no-audit
COPY mobile/ ./
ARG EXPO_PUBLIC_SUPPORT_EMAIL
ENV EXPO_OFFLINE=1 CI=1
RUN test -n "$EXPO_PUBLIC_SUPPORT_EMAIL" && npm run site

FROM node:24-bookworm-slim AS pilot
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit && npm cache clean --force
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/web ./web
RUN mkdir -p /data/photos && chown -R node:node /data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 PHOTO_DIR=/data/photos
EXPOSE 3000
CMD ["node","dist/pilot.js"]
