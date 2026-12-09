# syntax=docker/dockerfile:1
FROM node:22-slim AS base
WORKDIR /app

# Install workspace dependencies
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
RUN npm ci --workspace=@medrelay/shared --workspace=@medrelay/server --include-workspace-root

# Build shared contracts and server
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY server ./server
RUN npm run build -w @medrelay/shared && npm run build -w @medrelay/server

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/packages/shared/package.json ./packages/shared/
COPY --from=base /app/packages/shared/dist ./packages/shared/dist
COPY --from=base /app/server/package.json ./server/
COPY --from=base /app/server/dist ./server/dist

USER node
EXPOSE 8080
CMD ["node", "server/dist/server.js"]
