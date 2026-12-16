# Configurator Cloud

Configurator Cloud is a multi-tenant platform for building, pricing, and publishing interactive 3D product configurators. The first reference product is a modular sofa. The document model is not sofa-specific. Organizations are isolated. Plans limit projects, publications, storage, workspaces, and members. No payment provider is connected: a billing request stays pending until a platform administrator assigns the plan.

## Applications

- `apps/web` — marketing site, dashboard, asset library, and configurator editor. http://127.0.0.1:5173
- `apps/api` — NestJS API. http://127.0.0.1:3000
- `apps/configurator` — public runtime, preview, and iframe embed. http://127.0.0.1:5174

Shared packages live in `packages/`. The configuration and pricing engines do not import React or Three.js.

## Local setup

Requirements: Node.js 22, pnpm 10, PostgreSQL 16.

```bash
cp .env.example apps/api/.env
# Create the role and databases, then point DATABASE_URL at them.
pnpm install
pnpm --filter @configurator/api exec prisma migrate deploy
pnpm db:seed
pnpm dev
```

`docker-compose.yml` starts PostgreSQL and MinIO for machines that have Docker. This repository also runs against a local PostgreSQL instance. Asset files are stored on disk unless `ASSET_STORAGE=s3`.

The seed creates a demo manufacturer and publishes the sofa. It refuses to run when `NODE_ENV=production`.

- Email: `demo@configurator.studio`
- Password: `studio-demo-pass`
- Public configurator: http://127.0.0.1:5174/modular-sofa
- Embed: http://127.0.0.1:5174/embed/modular-sofa

## Scripts

- `pnpm dev` — build packages, then run the API and both web apps
- `pnpm test` — unit tests and the API integration test
- `pnpm test:e2e` — Playwright against the running apps, using the system Chrome
- `pnpm typecheck`
- `pnpm build`

The API integration test uses `configurator_test`. Create that database before `pnpm test`.

## Documentation

Architecture and engine contracts are in `docs/`. Start with `docs/PROJECT_STATUS.md` for what is finished, `docs/DEPLOYMENT.md` for a trial host, and `docs/KNOWN_ISSUES.md` for what is still open. `AGENTS.md` records the constraints for later changes.
