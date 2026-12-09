# syntax=docker/dockerfile:1

FROM node:22-slim AS builder
WORKDIR /app

# Install workspace dependencies (including build tooling)
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm ci

# Copy source and build shared, server, and React Vite client
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY server ./server
COPY client ./client

ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build -w @medrelay/shared \
  && npm run build -w @medrelay/server \
  && npm run build -w @medrelay/client

# Remove development dependencies so runner has production packages only
RUN npm prune --omit=dev

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/server/package.json ./server/
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

USER node
EXPOSE 8080

CMD ["node", "server/dist/server.js"]
