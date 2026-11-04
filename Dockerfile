# ── Stage 1: Build frontend ───────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Stage 2: Production runtime ───────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

# Install only production deps (includes better-sqlite3 native module)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy built frontend + server sources. server.ts imports routes/, lib/ and
# shared src/lib/* (categories, pricing, cities) — раньше копировался только
# server.ts, и контейнер падал на первом import.
COPY --from=builder /app/dist ./dist
COPY server.ts tsconfig.json ./
COPY routes ./routes
COPY lib ./lib
COPY src/lib ./src/lib
COPY src/types.ts ./src/types.ts
COPY public ./public
# tsx — devDependency; ставим явно, чтобы рантайм не качал его через npx.
RUN npm install --no-save tsx@4

# SQLite data directory (mount as volume in production!)
RUN mkdir -p /data public/models/uploads && chown -R node:node /data public/models/uploads
ENV DATABASE_URL=/data/ardesign.db
ENV NODE_ENV=production
ENV PORT=3000

# Run as non-root
USER node

EXPOSE 3000

# tsx compiles server.ts on-the-fly; in prod swap for pre-compiled JS
CMD ["npx", "tsx", "server.ts"]
