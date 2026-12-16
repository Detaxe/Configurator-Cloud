FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @configurator/config-schema --filter @configurator/configuration-engine --filter @configurator/pricing-engine build
RUN pnpm --filter @configurator/api build
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["node", "dist/main.js"]
