# API

The API is served under `/api`. Errors are `{ error: { code, message, details? } }`. Authenticated routes expect `Authorization: Bearer <accessToken>`.

POST routes that create a record return 201. Login, refresh, logout, quotes, preview links, and unpublish return 200.

## Auth

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/register` | Name, email, password of at least 10 characters, organization name. Returns tokens, user, and organizations. |
| POST | `/api/auth/login` | |
| POST | `/api/auth/refresh` | Rotates the refresh token. |
| POST | `/api/auth/logout` | Revokes the refresh token. |
| GET | `/api/auth/me` | |

## Organization and catalog

| Method | Path | Minimum role |
| --- | --- | --- |
| GET | `/api/organizations` | signed in |
| POST | `/api/organizations` | signed in, becomes owner |
| GET | `/api/organizations/:orgId` | VIEWER |
| GET | `/api/organizations/:orgId/members` | VIEWER |
| POST | `/api/organizations/:orgId/members` | ADMIN. The email must already be registered. The owner role cannot be assigned here. |
| PATCH | `/api/organizations/:orgId/members/:memberId` | ADMIN. Cannot change the owner. |
| GET | `/api/organizations/:orgId/leads` | VIEWER. Optional `status`, `configuratorId`, `from`, `to`. |
| GET | `/api/organizations/:orgId/leads/export` | VIEWER. CSV attachment. |
| PATCH | `/api/organizations/:orgId/leads/:leadId` | EDITOR. Body is `{ status }`. |
| GET | `/api/organizations/:orgId/overview` | VIEWER |
| GET | `/api/organizations/:orgId/analytics` | VIEWER, and the plan must include analytics. `days` is 1–90. |
| GET | `/api/organizations/:orgId/billing` | VIEWER |
| POST | `/api/organizations/:orgId/billing/requests` | ADMIN. Records a pending transaction. Does not change the plan. |
| PATCH | `/api/organizations/:orgId` | ADMIN. Body is `{ name }`. |
| GET, POST | `/api/organizations/:orgId/workspaces` | VIEWER, ADMIN. A second workspace requires the Business plan. |
| GET | `/api/organizations/:orgId/configurators` | VIEWER |
| GET, POST | `/api/organizations/:orgId/invitations` | ADMIN. Business plan. The response URL is the invitation. |
| GET | `/api/invitations/:token` | No auth. |
| POST | `/api/invitations/:token/accept` | Signed in, and the account email must match. |
| GET | `/api/organizations/:orgId/projects` | VIEWER |
| POST | `/api/organizations/:orgId/projects` | EDITOR |
| GET, PATCH | `/api/projects/:projectId` | VIEWER, EDITOR |
| DELETE | `/api/projects/:projectId` | ADMIN |
| GET, POST | `/api/projects/:projectId/configurators` | VIEWER, EDITOR. Template is `blank` or `modular-sofa`. |

## Configurator

| Method | Path | Minimum role |
| --- | --- | --- |
| GET | `/api/configurators/:id` | VIEWER. Viewers do not receive `previewKey`. |
| PUT | `/api/configurators/:id/draft` | EDITOR. Body is the document. Unknown assets are rejected. Response includes the priced default state. |
| POST | `/api/configurators/:id/quote` | VIEWER. Body is `{ state }`. |
| GET | `/api/configurators/:id/versions` | VIEWER |
| POST | `/api/configurators/:id/preview-link` | EDITOR |
| POST | `/api/configurators/:id/publications` | ADMIN. Body is `{ slug }`. Creates a version and returns `url`, `embedUrl`, and `embedHtml`. A second publish with a different slug returns 409 `slug_locked`. The same slug updates the version. |
| POST | `/api/configurators/:id/unpublish` | ADMIN |

## Assets

| Method | Path | Minimum role |
| --- | --- | --- |
| GET, POST | `/api/organizations/:orgId/assets` | VIEWER, EDITOR. Upload field name is `file`, maximum 40 MB. |
| GET | `/api/assets/:id` | VIEWER |
| GET | `/api/assets/:id/content` | VIEWER |
| DELETE | `/api/assets/:id` | EDITOR. Refused when a draft references it. |
| GET | `/api/public/assets/:id/content` | No auth. Only if an active publication or a preview draft references the file. |

GLB, PNG, JPEG, and WebP are accepted by magic bytes. SVG and other types are rejected.

## Public

| Method | Path |
| --- | --- |
| GET | `/api/public/configurators/:slug` |
| POST | `/api/public/configurators/:slug/quote` |
| POST | `/api/public/configurators/:slug/leads` |
| GET | `/api/public/preview/:previewKey` |
| POST | `/api/public/preview/:previewKey/quote` |
| GET | `/api/health` |

A lead body is `{ state, name, email, phone?, message? }`. The response total is computed on the server. Violations return 422. Unpublished slugs return 404. A plan without requests returns 403 `plan_feature`. The public payload includes `capabilities.leads`, `capabilities.showBranding`, and `capabilities.brandingHref`. A view is counted once per publication, UTC day, IP, and user agent.

`GET /api/plans` is public. Prices and limits come from the plan rows.

## Platform admin

These routes require `platformRole` `PLATFORM_ADMIN`. An organization role is not enough.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/users` | |
| GET | `/api/admin/organizations` | Includes plan, counts, storage, and view totals. |
| GET | `/api/admin/projects` | |
| GET | `/api/admin/leads` | |
| GET | `/api/admin/events` | Audit events. |
| PATCH | `/api/admin/organizations/:orgId/subscription` | `{ planCode, limitOverrides?, featureOverrides? }`. Sets the plan. Does not create a paid transaction. `limitOverrides: null` clears overrides. A partial object changes only the keys it includes. |
| PATCH | `/api/admin/plans/:code` | `{ name?, monthlyPriceCents?, limits? }`. `limits`, when sent, replaces the stored limit object. |

The SDK in `packages/sdk` wraps these routes for the web apps.
