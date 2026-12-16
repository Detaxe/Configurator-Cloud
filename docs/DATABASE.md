# Database

PostgreSQL is accessed through Prisma 7. The schema is `apps/api/prisma/schema.prisma`. The first migration is `prisma/migrations/20261216165754_init`.

There is no database URL in the Prisma schema. `apps/api/prisma.config.ts` reads `DATABASE_URL`.

## Tenancy

`Organization` is the tenant. `OrganizationMember` joins a user to an organization with one role: `OWNER`, `ADMIN`, `EDITOR`, or `VIEWER`. The pair of organization and user is unique.

`Project`, `Configurator`, `Asset`, `Publication`, and `Lead` all carry `organizationId`. A user who is not a member receives 404 for that tenant's records.

## Configurator data

`Configurator.draft` is JSON. `schemaVersion` records the document version, currently `1.0.0`. `previewKey` is unique and nullable.

`ConfiguratorVersion` stores `document` and a SHA-256 `contentHash` of the canonical JSON. `(configuratorId, versionNumber)` is unique. Versions are not updated after insert.

`Publication` belongs to one configurator. `publicSlug` is globally unique. `status` is `ACTIVE` or `UNPUBLISHED`. `versionId` points at the immutable version. Deleting a configurator cascades to its versions, publication, projection rows, and leads.

The projection, rebuilt on every draft save:

- `Product` is one-to-one with the configurator and holds the base price and currency.
- `ProductComponent` holds the commercial fields and, when the mesh is a GLB, `meshAssetId`.
- `OptionGroup` and `Option` hold selection mode and the price mode (`NONE`, `FIXED`, `PERCENT_OF_BASE`).
- `ConfigurationRule.definition` and `PriceRule.definition` store the declarative rule JSON.

Engines do not query these tables.

## Assets

`Asset.storageKey` is unique. The application writes `{organizationId}/{assetId}.{ext}` after sniffing the bytes. `kind` is `MODEL`, `TEXTURE`, or `IMAGE`. Deleting an asset is refused when a draft in the same organization references it.

## Shopper records

`CustomerConfiguration` stores the evaluated state, the server `priceMinor`, the currency, and the quote JSON. It points at the publication and the version that produced it.

`Lead` is one-to-one with a customer configuration and belongs to the organization. The dashboard lists the latest 200 leads. CSV export lists up to 5,000. `Lead.status` is `NEW`, `IN_REVIEW`, `QUOTED`, `WON`, `LOST`, or `ARCHIVED`.

## Indexes

Memberships are unique on organization plus user and indexed by user. Projects are indexed by organization and update time. Configurators are indexed by organization and project. Versions are unique on configurator plus version number and indexed by content hash. Assets, publications, and leads are indexed by organization. Leads are also ordered by creation time.
