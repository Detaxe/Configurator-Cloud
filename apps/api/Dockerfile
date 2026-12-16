FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm install --frozen-lockfile
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build pnpm --filter @configurator/config-schema --filter @configurator/configuration-engine --filter @configurator/pricing-engine --filter @configurator/billing build
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build pnpm --filter @configurator/api build
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["node", "dist/main.js"]
