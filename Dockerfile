FROM node:26-slim

WORKDIR /app

RUN npm install -g pnpm@11.22.0

# Manifests first, so dependency install is cached when only source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json ./packages/core/package.json
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps ./apps

RUN pnpm build

# Runtime defaults. Fly can override these; secrets come from `fly secrets`.
ENV NODE_ENV=production
ENV PORT=8787
EXPOSE 8787

# Starts the API, which also serves the built frontend, on 8787.
CMD ["node", "apps/server/dist/index.js"]
