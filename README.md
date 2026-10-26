# eSchool

Monorepo for the eSchool MVP: NestJS API, React admin panel, and Flutter mobile app.

**Architecture:** see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for modules, domain model, clients, roles, libraries, and how the apps talk over REST `/api/v1`.

**Design:** see [docs/DESIGN.md](docs/DESIGN.md) for the shared visual system (tokens, lists, branding) for mobile and admin.

**Gaps / plan:** see [docs/GAPS.md](docs/GAPS.md) for open features (living backlog). Ship notes: [CHANGELOG.md](CHANGELOG.md). When closing a gap, update GAPS + CHANGELOG + architecture/design as needed.

**Deploy (Vercel):** see [docs/DEPLOY.md](docs/DEPLOY.md) — API + admin + Flutter **web** (`apps/api`, `apps/admin`, `apps/mobile`). Native stores are separate (§6 in that doc).

## Structure

```
apps/
  api/      NestJS + Prisma (SQLite locally; Postgres via Docker optional)
  admin/    React (Vite) + Tailwind
  mobile/   Flutter (students / parents / teachers)
packages/
  shared/   Shared TypeScript types
docs/
  ARCHITECTURE.md
  DESIGN.md
  GAPS.md
CHANGELOG.md
```

## Quick start

**All apps (recommended):** from the repo root, `npm run runlocal` starts the API, admin, and Flutter web-server (no browser auto-launch) together, prints their URLs, and streams logs. Restart keys: `a`=api, `w`=admin, `m`=mobile, `r`=all; `q` or Ctrl+C stops everything.
- API: `http://localhost:3000/api/v1`
- Admin: `http://localhost:5173`
- Mobile: `http://127.0.0.1:8080` (open manually)

### 1. Database

**Local (default):** SQLite - no Docker required. `apps/api/.env` uses `DATABASE_URL="file:./dev.db"`.

**Optional Postgres:**

```bash
docker compose up -d
```

Then set `DATABASE_URL="postgresql://eschool:eschool@localhost:5432/eschool"` and change `provider` in `apps/api/prisma/schema.prisma` to `postgresql`.

### 2. API

```bash
cd apps/api
cp .env.example .env
npm install
npx prisma migrate dev
npm run seed
npm run start:dev
```

API: `http://localhost:3000/api/v1`

### 3. Admin

```bash
cd apps/admin
npm install
npm run dev
```

Admin: `http://localhost:5173`

### 4. Mobile

Install [Flutter](https://docs.flutter.dev/get-started/install), then:

```bash
cd apps/mobile
flutter create . --project-name eschool_mobile
flutter pub get
flutter run
```

For Android emulator, set API base to `http://10.0.2.2:3000/api/v1` via `--dart-define=API_BASE=...` or edit `lib/config.dart`.

## Tests

**API** (Vitest):

```bash
cd apps/api
npm test
```

Watch mode: `npm run test:watch` · coverage: `npm run test:cov`

**Mobile** (Flutter):

```bash
cd apps/mobile
flutter test
```

## Demo accounts (after seed)

| Role    | Email                        | Password  |
|---------|------------------------------|-----------|
| Admin   | admin@eschool.test           | Password1 |
| Teacher | math-teacher@eschool.test    | Password1 |
| Parent  | parent@eschool.test          | Password1 |
| Student | student@eschool.test         | Password1 |

More subject teachers and seed details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
