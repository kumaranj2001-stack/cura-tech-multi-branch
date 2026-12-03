# Multi-stage hardened production container for CuraTech Pharmacy ERP
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
# Builds production bundle with sourcemap: false
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV FORCE_HTTPS=true

# Non-root security execution
RUN addgroup -S curatech && adduser -S curatech -G curatech
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server ./server
COPY firestore.rules firestore.indexes.json ./
COPY --from=builder /app/dist ./dist
RUN mkdir -p /app/backups && chown -R curatech:curatech /app

USER curatech
EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1

CMD ["node", "server/index.mjs"]
