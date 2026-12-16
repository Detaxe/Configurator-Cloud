# Deployment

Nothing in this repository has been deployed. These are the steps for a trial host. Do not write that a URL is live until a deploy has actually finished.

## What runs where

| Piece | Process | Suggested host |
| --- | --- | --- |
| Dashboard `apps/web` | Static Vite build | Vercel project, root `apps/web` |
| Public runtime `apps/configurator` | Static Vite build | A second Vercel project, root `apps/configurator` |
| API `apps/api` | Node 22, `node dist/main.js` | A container host, using `apps/api/Dockerfile` |
| PostgreSQL 16 | Prisma migrations | A managed Postgres instance |
| Asset bytes | Local disk or S3 | S3-compatible storage when more than one API instance runs |

Vercel rewrites send unknown paths to `index.html`. The public project sets `Content-Security-Policy: frame-ancestors *` and does not set `X-Frame-Options`. A host default of `X-Frame-Options: DENY` would break embeds. Remove that header if the host adds it.

The API is not a Vercel function. It keeps a Prisma connection, accepts uploads, and holds rate limits in memory. Splitting it into functions is a later rewrite, not a configuration switch.

The Docker build compiles `@configurator/billing` and the engines, then the API. `DATABASE_URL` during `docker build` is a placeholder used only so Prisma can generate a client. The running container must receive the real URL. The image does not keep the placeholder.

## Environment

Copy `.env.example` to `apps/api/.env` for local work. On the API host, set the same names in the process environment.

| Name | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres URL. The API refuses to start without it. |
| `JWT_ACCESS_SECRET` | yes | At least 32 characters. Not the sample string. |
| `JWT_REFRESH_SECRET` | yes | At least 32 characters. Different from the access secret. |
| `WEB_ORIGIN` | yes | Dashboard origin, comma-separated if both `localhost` and the public origin are needed. CORS uses this. |
| `CONFIGURATOR_ORIGIN` | yes | Public runtime origin. CORS uses this. |
| `PUBLIC_APP_URL` | yes | Origin written into published URLs and embed snippets. No trailing path. |
| `ASSET_STORAGE` | no | `local` or `s3`. Default `local`. |
| `ASSET_LOCAL_DIR` | local only | Directory on the API host. Lost when the container disk is ephemeral. |
| `S3_ENDPOINT` | s3 | Path-style endpoint. MinIO and most S3-compatible stores work. |
| `S3_REGION` | s3 | |
| `S3_BUCKET` | s3 | |
| `S3_ACCESS_KEY` | s3 | |
| `S3_SECRET_KEY` | s3 | |
| `PORT` | no | Default 3000. |
| `SEED_DEMO` | no | Must not be `true` when `NODE_ENV=production`. The seed throws in that case. |
| `TRUST_PROXY` | no | Set `true` only behind a proxy that overwrites `X-Forwarded-For` with the client address. |

Dashboard build:

```bash
VITE_API_URL=https://api.example.invalid VITE_CONFIGURATOR_ORIGIN=https://config.example.invalid pnpm --filter @configurator/web build
```

Public runtime build:

```bash
VITE_API_URL=https://api.example.invalid pnpm --filter @configurator/configurator build
```

Replace the invalid hosts with the real ones. An empty `VITE_API_URL` is only correct when the page and the API share an origin through a dev proxy.

## Migrations and health

```bash
pnpm --filter @configurator/api exec prisma migrate deploy
```

`GET /api/health` runs `SELECT 1` and returns `{ "ok": true }`. A database outage fails the check. Register, login, and public-request limits are rows in that same database, so they apply across every API process that uses it.

## Backups

The application does not ship a backup job. The Postgres host should take a daily physical or logical backup and keep it outside the database server. Restoring means creating a new database, loading the backup, pointing `DATABASE_URL` at it, and running `prisma migrate deploy` if the backup is behind the current migration. Asset objects need the same retention as the database, because a row without its object is a broken model. Local disk storage has no backup unless the operator copies `ASSET_LOCAL_DIR`.

## Trial order

1. Create Postgres and an object bucket.
2. Set the API environment, build the image, run migrations, start the API, and confirm `/api/health`.
3. Build both frontends with those origins and deploy them to Vercel.
4. Register a new account. Do not run the demo seed on a production database.
5. Publish a configurator and open the embed from a page on another origin.

A billing request in that environment still stays pending.
