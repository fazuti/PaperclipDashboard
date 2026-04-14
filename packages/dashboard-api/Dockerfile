FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/dashboard-api/package.json packages/dashboard-api/
RUN npm ci --workspace=packages/dashboard-api --include-workspace-root
COPY packages/dashboard-api packages/dashboard-api
RUN npm run build -w packages/dashboard-api

FROM node:22-slim
WORKDIR /app
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/packages/dashboard-api/package.json packages/dashboard-api/
RUN npm ci --workspace=packages/dashboard-api --include-workspace-root --omit=dev
COPY --from=builder /app/packages/dashboard-api/dist packages/dashboard-api/dist
RUN mkdir -p /app/data /app/backups && chown -R node:node /app/data /app/backups
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=10s \
  CMD node -e "fetch('http://localhost:3001/api/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"
CMD ["node", "packages/dashboard-api/dist/server.js"]
