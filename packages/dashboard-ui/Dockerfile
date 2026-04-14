FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/dashboard-ui/package.json packages/dashboard-ui/
RUN npm ci --workspace=packages/dashboard-ui --include-workspace-root
COPY packages/dashboard-ui packages/dashboard-ui
RUN npm run build -w packages/dashboard-ui

FROM nginx:alpine
COPY --from=builder /app/packages/dashboard-ui/dist /usr/share/nginx/html
COPY packages/dashboard-ui/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
