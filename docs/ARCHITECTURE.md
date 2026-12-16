# Architecture

The repository is a pnpm workspace with one modular backend and two React applications.

```
apps/web            dashboard and editor
apps/api            NestJS REST API
apps/configurator   public runtime, preview, embed

packages/config-schema
packages/configuration-engine
packages/pricing-engine
packages/editor-core
packages/three-engine
packages/ui
packages/sdk
packages/billing
```

## Contracts

| Package | May depend on | Must not depend on |
| --- | --- | --- |
| config-schema | nothing in the workspace | React, Three, Nest |
| configuration-engine | config-schema | React, Three, pricing |
| pricing-engine | config-schema, configuration-engine | React, Three |
| editor-core | config-schema | React, Three, the API |
| three-engine | config-schema, React, Three | pricing, editor-core, the API |
| sdk | config-schema | editor-core, Three |
| billing | config-schema | React, Three, the API, Prisma |
| apps/configurator | schema, both engines, three-engine, sdk, ui | editor-core |
| apps/api | schema, both engines, billing | React, Three, editor-core |

`VisualScene` is a plain data object defined in the schema. The configuration engine builds it with `toVisualScene`. The three engine only renders it. Asset URLs are resolved by the application: the editor fetches private files into blob URLs because `useGLTF` cannot set an Authorization header, and the public runtime uses `/api/public/assets/:id/content`.

## Source of truth

The editable document is `Configurator.draft`. Saving it is one transaction: the JSON is stored and the relational product, component, option, and rule rows are deleted and inserted again. Those rows are a projection for querying. The engines never read them.

Publishing copies the validated draft into a new `ConfiguratorVersion` and points the configurator's single `Publication` at that version. The public slug is chosen on the first publish and then locked. A later publish moves the pointer to a new version and keeps the URL. Unpublishing sets the publication to `UNPUBLISHED` and does not delete the version or free the slug.

Every organization has one subscription. The plan row is the editable price and limit configuration. `packages/billing` seeds it and resolves overrides. Subscription limit and feature overrides win over the plan row, which wins over the code catalog. `EntitlementService` is the only place that turns that resolution into a 403 `plan_limit` or `plan_feature`. Recording a view or a request is not the same as being allowed to read analytics.

`BillingProvider` is the seam for a later payment provider. `ManualBillingProvider` and the unused Stripe adapter both return checkout status `unavailable`. A billing request inserts a `PENDING` transaction and leaves the plan unchanged. There is no path that marks a transaction `PAID`.

Reserved capability names (`customDomain`, `apiAccess`, `prioritySupport`, `marketplace`, `whiteLabel`, `aiCredits`, `agencyWorkspace`, `assetPacks`) live on the plan so a later module can read them. They do not enable routes.

Preview is not a second publication. An editor creates a `previewKey`. The public app loads the draft with that key. The key is a capability: anyone who has the link can see the draft.

## Request path

The browser and the API both call `evaluateConfiguration` and `quoteConfiguration`. The API ignores any total sent by the client. A lead is stored only for an active publication, and only when the evaluated configuration has no violations.

## Runtime choices

- TypeScript 5.9, strict. Nest and Prisma are CommonJS.
- Zod 3 validates HTTP bodies. The configurator document is validated by the schema package, not by Zod, so user documents are never compiled into functions.
- Prisma 7 with the PostgreSQL driver adapter. The client is generated to `apps/api/src/generated/prisma`, which is not committed.
- Three.js 0.182. Release 0.187 does not ship TypeScript types.
- Vite aliases `@configurator/*` to package source so the React apps can compile the JSX. The API consumes the CommonJS build.
- Default asset storage is the local directory in `ASSET_LOCAL_DIR`. `ASSET_STORAGE=s3` uses a path-style S3 client, which is what MinIO expects.

## Authentication

Access tokens are HS256 JWTs, type `access`, with a 15 minute lifetime. Refresh tokens are random, stored as SHA-256, and rotated. Presenting a refresh token that was already rotated revokes every remaining refresh token for that user. The browser sends `Authorization: Bearer`. Passwords are hashed with bcrypt at cost 12. Register and login are limited to 10 requests a minute per IP. Lead submission is limited to 20. The counters are rows in `RateLimitBucket`, so every API process connected to the same database shares them. `TRUST_PROXY=false` means the limit sees the socket address. Each API process logs one JSON line per finished request: method, path without the query string, status, and duration. The line does not include the body or the authorization header.

CORS allows the web and configurator origins. The JSON body limit is 2 MB. The public app sends `Content-Security-Policy: frame-ancestors *` and does not set `X-Frame-Options`, so a manufacturer page can embed it.
