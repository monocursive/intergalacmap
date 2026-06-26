# Les intergalactiques poster map

Internal map for tracking festival poster placement in Lyon.

## Features

- Password-gated site with one shared password.
- Interactive Leaflet map limited to the Lyon area.
- Two pin states: `done` for posters already displayed, `todo` for suggested places.
- Create, edit, move, comment on, and delete pins.
- Cloudflare Workers backend with D1 storage and Drizzle schema definitions.
- OpenStreetMap raster tiles with visible attribution.

## Local development

```bash
npm install
npm run db:migrate:local
npm run dev
```

The local fallback password is:

```text
intergalactiques-local
```

That fallback only works on `localhost`, `127.0.0.1`, or `::1`.

## Production setup

Automated deploy:

```bash
npm run deploy:cloudflare
```

The script will:

- check Wrangler authentication
- create the remote D1 database if it does not exist
- update `wrangler.jsonc` with the remote D1 `database_id`
- set the `APP_PASSWORD` Worker secret
- apply remote D1 migrations
- build and deploy the Worker

By default the script sets `APP_PASSWORD` to `intergalactose`. Override it with:

```bash
APP_PASSWORD="another-password" npm run deploy:cloudflare
```

Manual setup:

Create the D1 database:

```bash
npx wrangler d1 create affiches_intergalactiques
```

Copy the returned `database_id` into `wrangler.jsonc`, replacing the placeholder ID.

Set the shared site password as a secret:

```bash
npx wrangler secret put APP_PASSWORD
```

Apply migrations and deploy:

```bash
npm run db:migrate:remote
npm run deploy
```

## Database

The Drizzle schema is in `src/db/schema.ts`.

The first D1 migration is in `migrations/0001_create_pins.sql`.

After changing the schema, generate a migration with:

```bash
npm run db:generate
```
