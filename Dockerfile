FROM node:26-slim

WORKDIR /app

RUN npm install -g pnpm@11.22.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

RUN pnpm install --frozen-lockfile
RUN pnpm build

# Runtime defaults. Fly can override these; secrets come from `fly secrets`.
ENV NODE_ENV=production
ENV PORT=8787
EXPOSE 8787

# Starts the API, which also serves the built frontend, on 8787.
CMD ["node", "apps/server/dist/index.js"]
