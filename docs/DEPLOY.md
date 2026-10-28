# Deploy to Vercel

Three Vercel projects from the same Git repo:

| Project | Root Directory | What it is |
|---------|----------------|------------|
| `eschool-api` | `apps/api` | NestJS API |
| `eschool-admin` | `apps/admin` | Vite React admin |
| `eschool-mobile` | `apps/mobile` | **Flutter web** (static) |

**Native iOS/Android** are not hosted on Vercel — build APK/IPA locally or in CI and ship via Play Store / App Store (see §6).

> **SQLite on Vercel is ephemeral.** The API stores the DB and uploads under `/tmp`. Data resets when the instance is replaced. Fine for demos; for durable production use a host with a volume (Railway/Render) or migrate to Postgres + blob storage later.

---

## 1. Prerequisites

- GitHub/GitLab/Bitbucket repo with this code pushed
- [Vercel](https://vercel.com) account
- Node 20+ locally (optional, for CLI)

Refresh the demo DB after schema/seed changes (ships as `apps/api/src/data/bootstrap.db` for Vercel):

```bash
cd apps/api
# ensure prisma/dev.db is migrated + seeded, then:
npm run bootstrap:db
git add prisma/bootstrap.db src/data/bootstrap.db && git commit -m "Refresh API bootstrap DB"
```

On each cold start the API copies that file into `/tmp` when the runtime DB is missing or empty.

---

## 2. Deploy the API

1. [vercel.com/new](https://vercel.com/new) → import the repo.
2. **Root Directory:** `apps/api` (Edit → select folder).
3. Leave Framework as NestJS / auto. Install command comes from `apps/api/vercel.json`.
4. **Environment variables** (Production + Preview):

| Name | Value |
|------|--------|
| `JWT_SECRET` | long random string (≥16 chars) |
| `JWT_REFRESH_SECRET` | long random string (≥16 chars) |
| `JWT_EXPIRES_IN` | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | `7d` |
| `CORS_ORIGIN` | **Required** — API refuses to boot if empty on Vercel. Comma-separated full origins, e.g. `https://eschool-admin-sooty.vercel.app` (include `https://`; set after admin deploy; then redeploy API). Also gates cookie CSRF on `/auth/refresh`. |
| `DATABASE_URL` | `file:/tmp/eschool-data/eschool.db` (optional; default on Vercel) |

5. Deploy. Copy the URL, e.g. `https://eschool-api.vercel.app`.

Demo logins (from bootstrap seed): `admin@eschool.test` / `Password1`.

---

## 3. Deploy the admin panel

1. [vercel.com/new](https://vercel.com/new) → same repo again → **Add New Project**.
2. **Root Directory:** `apps/admin`.
3. Framework: Vite (from `apps/admin/vercel.json`). SPA rewrites are already set.
4. **Environment variables:**

| Name | Value |
|------|--------|
| `VITE_API_URL` | `https://eschool-api.vercel.app/api/v1` (must include `https://` or the browser will call your admin host instead) |

5. Deploy. Copy the admin URL.

---

## 4. Deploy Flutter web (mobile UI in the browser)

Vercel has no Flutter runtime — the build script clones the Flutter SDK, then emits static files under `build/web`.

1. [vercel.com/new](https://vercel.com/new) → same repo → **Add New Project**.
2. **Root Directory:** `apps/mobile`.
3. Framework: Other (`apps/mobile/vercel.json`). First build can take several minutes (Flutter download).
4. **Environment variables** (needed at **build** time):

| Name | Value |
|------|--------|
| `API_BASE` | `https://eschool-api.vercel.app/api/v1` (must include `https://`; rebuild required after changing) |

5. Deploy. Copy the mobile web URL.

6. Update API `CORS_ORIGIN` to include **both** admin and mobile URLs (comma-separated) → Redeploy API.

Local preview of the same web build:

```bash
cd apps/mobile
flutter pub get
flutter build web --release --dart-define=API_BASE=https://<your-api-host>/api/v1
# then: npx serve build/web
```

---

## 5. CLI alternative

```bash
# API
cd apps/api
npx vercel link
npx vercel env add JWT_SECRET
# …other env vars…
npx vercel --prod

# Admin
cd ../admin
npx vercel link
npx vercel env add VITE_API_URL
npx vercel --prod

# Flutter web
cd ../mobile
npx vercel link
npx vercel env add API_BASE
npx vercel --prod
```

---

## 6. Native Android / iOS (not Vercel)

Point the app at your hosted API with `--dart-define`:

```bash
cd apps/mobile

# Android emulator → host machine API still uses 10.0.2.2; production uses https
flutter run --dart-define=API_BASE=https://<your-api-host>/api/v1

# Release artifacts
flutter build apk --dart-define=API_BASE=https://<your-api-host>/api/v1
flutter build appbundle --dart-define=API_BASE=https://<your-api-host>/api/v1
flutter build ipa --dart-define=API_BASE=https://<your-api-host>/api/v1   # macOS + Xcode
```

Distribute via Play Console / App Store Connect (or Firebase App Distribution for testers).

---

## 7. Verify

1. Open `https://<api-host>/` — should not show `FUNCTION_INVOCATION_FAILED`.
2. Admin URL → sign in with a demo account.
3. Mobile web URL → same.
4. If the browser shows “Provisional headers” / failed `login`: the API is crashing or CORS is wrong. Open the API project → **Runtime Logs** and fix the stack trace (often missing `JWT_SECRET`, or SQLite native module issues on Vercel).
5. Confirm `VITE_API_URL` / `API_BASE` use full `https://…/api/v1` URLs.

### Required API env (boot will fail without these)

| Name | Notes |
|------|--------|
| `JWT_SECRET` | ≥16 characters |
| `JWT_REFRESH_SECRET` | ≥16 characters |
| `CORS_ORIGIN` | `https://admin…` (required; boot fails if empty) |
| `NODE_OPTIONS` | `--experimental-require-module` (Nest 12 + CJS `@nestjs/throttler` on Vercel; also set in `apps/api/vercel.json`) |
| `DATABASE_URL` | `file:/tmp/eschool-data/eschool.db` (required on Vercel; also defaulted in `apps/api/vercel.json`) |

If Runtime Logs show `ERR_REQUIRE_ESM` from `@nestjs/throttler`, confirm `NODE_OPTIONS` is present and redeploy. Prefer Node **20.19+** on the project (Settings → Node.js Version).

If logs show `Configuration key "DATABASE_URL" does not exist`, set `DATABASE_URL` as above and redeploy (or push the latest API defaults).

---

## Durable API (optional)

If you need persisted SQLite + uploads without migrating to Postgres:

- Deploy `apps/api` to [Railway](https://railway.app) or [Render](https://render.com) with a persistent disk.
- Point admin `VITE_API_URL` and mobile `API_BASE` at that host.
- Keep admin + Flutter web on Vercel as above.
