# syntax=docker/dockerfile:1.7
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --include=dev

FROM node:20-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:20-alpine AS runtime
WORKDIR /app
RUN addgroup -S nexus && adduser -S nexus -G nexus
ENV NODE_ENV=production PORT=4000 NPM_CONFIG_LOGLEVEL=warn
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --chown=nexus:nexus . .
USER nexus
EXPOSE 4000
CMD ["node", "server.js"]
