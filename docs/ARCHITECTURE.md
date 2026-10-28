# eSchool architecture

> **Living document.** Maintainers must update this file whenever architecture, major libraries, domain models, endpoint groups, or cross-cutting patterns change so it always reflects the current codebase.
>
> **Feature backlog:** open product gaps live in [`GAPS.md`](GAPS.md). When shipping a gap, remove it there, add a [`CHANGELOG.md`](../CHANGELOG.md) entry, and update this file (and [`DESIGN.md`](DESIGN.md) if UI patterns change).

---

## 1. Monorepo overview

npm workspaces monorepo (root `package.json`) with three apps and a small shared package:

```
eschool/
├── apps/
│   ├── api/          NestJS + Prisma REST API
│   ├── admin/        React (Vite) admin web app
│   └── mobile/       Flutter app (students / parents / teachers)
├── packages/
│   └── shared/       Shared TypeScript types (@eschool/shared)
├── docker-compose.yml   Optional Postgres 16
└── docs/
    ├── ARCHITECTURE.md  ← this file
    ├── DESIGN.md          Shared UI design system (mobile + admin)
    └── GAPS.md            Open feature gaps (living plan)
```

| Piece | Role |
|-------|------|
| `apps/api` | Single backend; global prefix `api/v1`; JWT auth; Prisma ORM |
| `apps/admin` | Admin-only web UI; proxies `/api` → API in Vite dev |
| `apps/mobile` | Role-based Flutter client; talks to same REST API |
| `packages/shared` | Lightweight shared types (`Role`, assignment focus shapes); not yet wired into app imports |

**How apps talk:** both clients call **REST** at `/api/v1/*` over HTTP. Admin defaults to same-origin `/api/v1` (Vite proxy). Mobile uses `http://localhost:3000/api/v1` (or `--dart-define=API_BASE=...`, e.g. `http://10.0.2.2:3000/api/v1` on Android emulator).

```mermaid
flowchart LR
  Admin["Admin (Vite/React)"] -->|REST JWT| API["API NestJS /api/v1"]
  Mobile["Mobile (Flutter)"] -->|REST JWT| API
  API --> DB[(Prisma: SQLite local / Postgres optional)]
```

Root scripts: `npm run api`, `npm run admin`, `npm run seed`, `npm run db:migrate`, `npm run db:generate`.

---

## 2. API (`apps/api`)

### Stack

- **NestJS 11** + Express, global ValidationPipe (whitelist + transform)
- **Prisma 6** + **SQLite** by default (`DATABASE_URL="file:./dev.db"`)
- **Auth:** Passport JWT + refresh tokens stored in DB
- **Config:** `@nestjs/config` from `.env` (`JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, …)

### Database

- **Local default:** SQLite via Prisma (`provider = "sqlite"` in `prisma/schema.prisma`).
- **Optional Postgres:** `docker compose up -d` starts `postgres:16-alpine` (`eschool`/`eschool` on `localhost:5432`). Switch `DATABASE_URL` and schema `provider` to `postgresql`, then migrate.

### Nest modules

Registered in `app.module.ts`:

| Module | Path prefix | Responsibility |
|--------|-------------|----------------|
| `AuthModule` | `auth` | Login, refresh, `me` |
| `UsersModule` | `users` | Admin user CRUD + CSV export/import |
| `AuditModule` | `audit-logs` | Append-only school activity log (admin) |
| `SchoolsModule` | `schools` | Organization branches, active-branch switch, mine branding |
| `ClassesModule` | `classes` | Classes, enrollments, parent links, student progress |
| `AttendanceModule` | `attendance` | Sessions + records |
| `AnnouncementsModule` | `announcements` | Class announcements |
| `GradesModule` | `grades` | Grade entries |
| `SemestersModule` | `semesters` | Term/semester catalog |
| `HomeworkModule` | `assignments` | Homework/tests + focus feed + completion |
| `CoursesModule` | `courses` | Courses → chapters → lessons (create + patch) |
| `AttachmentsModule` | `attachments` | Optional file uploads (lesson / assignment / submission) |
| `CommentsModule` | `comments` | Comments on lessons, chapters, assignments; admin moderation + EN/FR/AR blocklist |
| `ScheduleModule` | `schedule` | Timetable sessions |
| `MessagesModule` | `messages` | 1:1 DMs (student ↔ teacher); admin moderation + shared EN/FR/AR blocklist |
| `DashboardModule` | `dashboard` | Admin stats |
| `PrismaModule` | - | Shared Prisma client |

Cross-cutting: `common/` - `JwtAuthGuard`, `RolesGuard`, `@Roles()`, `@CurrentUser()`.

### Auth & roles

- **Roles enum:** `ADMIN` | `ORG_ADMIN` | `TEACHER` | `PARENT` | `STUDENT`
- **`ORG_ADMIN`:** organization-level admin; `RolesGuard` treats them as satisfying any `@Roles(ADMIN)` endpoint. They may create branches and switch active `User.schoolId` within their org (JWT strategy reloads user from DB each request, so switch takes effect immediately).
- **Login** `POST /auth/login` → access JWT (payload: `sub`, `email`, `role`) + opaque refresh token (DB, ~7 days). **Must** be rate-limited (see §8).
- **Refresh** `POST /auth/refresh` rotates refresh token. **Must** be rate-limited; prefer hashed storage + logout/revoke (see §8).
- **Me** `GET /auth/me` (JWT required)
- Endpoints use `@UseGuards(JwtAuthGuard, RolesGuard)`; missing `@Roles` means any authenticated role may call - **service-layer scoping is mandatory** (see §8). Prefer `isAdminRole()` in services for ADMIN/ORG_ADMIN checks.
- **`JWT_SECRET` must be set** in every environment; the API must fail closed if it is missing (no hardcoded fallback in `jwt.strategy.ts`).

### Domain models (Prisma)

| Area | Models | Notes |
|------|--------|-------|
| Organization / branches | `Organization`, `School` | Org owns many campus `School` rows (`organizationId`, optional `code`/`area`). All tenant data is scoped by `School.id` (`schoolId`) |
| School / branding | `School` | `name`, `timezone`, `logoUrl`, `primaryColor`, `secondaryColor`, `code`, `area` |
| Users | `User`, `RefreshToken`, `AuditLog` | Scoped by `schoolId`; bcrypt password hash; append-only audit |
| Classes | `ClassGroup` (main class / grade), `ClassRoom` (section), `Enrollment`, `ParentLink` | Optional class (homeroom) teacher; sections belong to a group; parent↔child links |
| Courses | `Course`, `Chapter`, `Lesson` | Course has dedicated teacher; nested chapters/lessons |
| Assignments | `Assignment`, `AssignmentCompletion`, `AssignmentStep`, `QuizQuestion`, `QuizOption`, `QuizAnswer` | Types `HOMEWORK` \| `TEST`; optional `gradingMode` (`NONE` default \| `MANUAL` \| `AUTO` \| `MIXED`) + `maxScore`; AUTO quizzes use MC/TRUE_FALSE questions; completion may hold `submissionText`, `score`, `feedback` + quiz answers; steps with attachments via `AttachmentTargetType.STEP` |
| Attachments | `Attachment` | Polymorphic `targetType` (`LESSON` \| `ASSIGNMENT` \| `SUBMISSION`) + `targetId`; files under `apps/api/uploads/`; soft-delete via `deletedAt` |
| Comments | `Comment` | Polymorphic `targetType` (`LESSON` \| `CHAPTER` \| `ASSIGNMENT`) + `targetId`; optional `hiddenAt` / `hiddenById` for admin moderation |
| Schedule | `ScheduleSession` | Class + optional course, room, start/end |
| Attendance | `AttendanceSession`, `AttendanceRecord` | Statuses PRESENT/ABSENT/LATE/EXCUSED |
| Messaging | `Conversation`, `Message` | 1:1; `participantAId` &lt; `participantBId` for uniqueness; `Message.hiddenAt` / `hiddenById` for admin hide |
| Semesters / grades | `Semester`, `GradeEntry` | Grades optionally tied to course + semester |
| Comms | `Announcement` | Per class |

### Key endpoint groups

All under `/api/v1`:

| Group | Main routes |
|-------|-------------|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me` |
| Schools | `GET /schools` (org-scoped branches), `POST /schools` (ORG_ADMIN create branch), `POST /schools/active` (ORG_ADMIN switch), `GET|PATCH /schools/mine`, `POST|DELETE /schools/mine/logo`; public `GET /public/logos/:filename` |
| Users | `GET|POST /users`, `GET|PATCH|DELETE /users/:id`, `POST /users/bulk-delete`, `GET /users/export`, `POST /users/import` |
| Classes | `GET|POST /classes`, `GET|POST /classes/groups`, enrollments, `GET /classes/enrollments/export`, `POST /classes/enrollments/import`, `GET /classes/my-children` (parent), parent-links |
| Assignments | `GET /assignments/focus`, list/create/patch, `GET …/:id`, `GET …/:id/students`, `PATCH …/completion`, `PATCH …/grade` (MANUAL), question CRUD `POST …/:id/questions` + `PATCH/DELETE …/questions/:id`, `POST …/:id/quiz/submit` (AUTO) |
| Courses | `GET /courses`, `GET /courses/:id`, create + `PATCH` course/chapter/lesson, nested create chapters/lessons |
| Attachments | `GET /attachments?targetType&targetId`, `POST /attachments` (multipart), `GET …/:id/download`, `DELETE …/:id` |
| Audit | `GET /audit-logs` (ADMIN; school-scoped) |
| Schedule | `GET|POST /schedule` |
| Attendance | `POST /attendance/sessions` (upsert by class+day), `GET /attendance`, `DELETE` / bulk-delete |
| Announcements | `GET|POST /announcements`, `GET|PATCH|DELETE /announcements/:id`, bulk-delete |
| Grades | `GET|POST /grades`, `GET /grades/export`, `POST /grades/import` |
| Semesters | `GET|POST /semesters`, `PATCH|DELETE /semesters/:id` |
| Messages | `GET /messages/contacts`, conversations, thread messages, `POST /messages`; admin `GET /messages/moderation`, `PATCH …/:id/visibility`, `DELETE …/:id`, `GET /messages/moderation/blocked-words` |
| Dashboard | `GET /dashboard/stats` (admin) |

### Seed / demo accounts

`npm run seed` → `apps/api/prisma/seed.ts` (tsx). Wipes related tables and seeds **Sunrise Academy** with demos:

| Role | Email | Password |
|------|-------|----------|
| Org admin (all branches) | `admin@eschool.test` | `Password1` |
| Branch admin (North only) | `branch-admin@eschool.test` | `Password1` |
| Parent | `parent@eschool.test` | `Password1` |
| Student | `student@eschool.test` | `Password1` |
| Teachers | `math-teacher@eschool.test`, `science-teacher@eschool.test`, `physics-teacher@eschool.test`, `english-teacher@eschool.test`, `arabic-teacher@eschool.test`, `history-geography-teacher@eschool.test` | `Password1` |

Seeds **Sunrise Academy** org with two campuses: **Downtown (DTN)** (full demo data) and **North (NTH)** (branch-admin only). Downtown also gets extra students per class, courses/chapters/lessons, schedule, grades, assignments, sample DMs, branding colors (`#CCEABC` / `#FDCC9D`), plus sample lesson/assignment/submission attachments and comments (tiny `.txt` files under `uploads/`).

---

## 3. Admin web (`apps/admin`)

### Stack

- **Vite 6** + **React 19** + **TypeScript**
- **Tailwind CSS 4** (`@tailwindcss/vite`)
- **react-router-dom 7**, **i18next** / **react-i18next**
- Dev proxy: `/api` → `http://127.0.0.1:3000` (`vite.config.ts`)
- **UI:** shared design tokens/patterns in [DESIGN.md](./DESIGN.md); CSS vars in `src/index.css` (aligned with mobile `AppColors`)

### Structure

```
src/
├── main.tsx          Theme + BrowserRouter bootstrap
├── App.tsx           Routes + auth gate + BrandingProvider
├── auth.tsx          JWT in localStorage; ADMIN / ORG_ADMIN login
├── branding.tsx      Loads /schools/mine → CSS vars
├── theme.tsx         light / dark / system
├── i18n.ts           en / ar / fr + RTL for ar
├── lib/api.ts        fetch client to /api/v1
├── components/       Layout (branch switcher for ORG_ADMIN), LanguageSwitcher, ThemeSwitcher
├── pages/            Feature pages
└── locales/          en.json, ar.json, fr.json
```

### Routing (admin-only)

Protected layout (sidebar + outlet). Login accepts `ADMIN` and `ORG_ADMIN`. Org admins get a sidebar **active branch** select and `/branches` management.

| Path | Page |
|------|------|
| `/login` | Login |
| `/` | Dashboard (stats) |
| `/users` | Users |
| `/classes` | Classes / enroll / parent links |
| `/courses` | Courses list |
| `/courses/new` · `/courses/:id/edit` | Create / edit course |
| `/courses/:id/curriculum` | Chapters + lessons create/edit tree |
| `/attendance` | Attendance list |
| `/attendance/take` | Take / retake roll (section + date + statuses) |
| `/announcements` | Announcements list |
| `/announcements/new` · `/announcements/:id/edit` | Create / edit announcement |
| `/grades` | Grades |
| `/semesters` | Semesters |
| `/homework` | Assignments list |
| `/homework/new` | Create assignment |
| `/homework/:id` | Detail: minutes, steps, student completion |
| `/schedule` | Timetable / holidays |
| `/branches` | Organization campuses; ORG_ADMIN create + switch |
| `/comments` | Comment moderation (hide / unhide / delete, blocklist view) |
| `/audit` | School audit log (users, enrollments, grades, CSV) |
| `/messages` | Message moderation (hide / unhide / delete, blocklist view) |
| `/branding` | School name, colors, logo upload (+ optional URL) |

### UX cross-cuts

- **i18n:** `eschool_lang` in localStorage; Arabic sets `dir=rtl`
- **Dark mode:** `eschool_theme` (`system` \| `light` \| `dark`); `html.dark` class
- **Branding:** `--brand-primary` / `--brand-secondary` from school; sidebar uses primary
- **List screens:** server-backed paging via `useServerListQuery` (see **§5 List pagination**). Do not fetch a full school list and page it with `useListQuery` alone.

---

## 4. Mobile (`apps/mobile`)

### Stack

- **Flutter** (SDK ≥3.3), Material 3
- **UI:** [DESIGN.md](./DESIGN.md) - tokens in `lib/theme.dart` (`AppColors`, `AppSpace`, `DenseListRow`, …)
- **http**, **shared_preferences**, **intl** + **flutter_localizations**
- Codegen l10n from ARB (`l10n.yaml` → `lib/l10n/`)

### Structure

```
lib/
├── main.dart              Boot, theme/locale/font wiring, role home routing
├── config.dart            kApiBaseUrl (API_BASE dart-define)
├── api.dart               ApiClient (token + get/post/patch)
├── theme.dart             AppColors, ThemeController, FontSizeController, widgets
├── locale_branding.dart   LocaleController + BrandingController
├── l10n/                  app_en.arb, app_ar.arb, app_fr.arb (+ generated)
├── screens/               Feature screens
└── widgets/               KeepAlivePage, pickers, assignment meta
```

### Role routing (after `/auth/me`)

| Role | Home |
|------|------|
| `STUDENT` / `PARENT` | `StudentParentHome` - shared shell; parents pick child via `/classes/my-children` |
| `TEACHER` | `TeacherHome` |
| `ADMIN` | Message: use web admin panel |

### Navigation pattern

- **Bottom floating glass tabs** + **PageView** (swipe between tabs, `KeepAlivePage`)
- **Flat top bar** with ⋮ menu for language + theme
- **More tab** (profile avatar) for secondary features (replaces hamburger drawer)
- **Settings** (push from More): language, theme, font scale
- Home shows a swipeable Due Tomorrow / This Week card (Homework + Tests sections) plus Tomorrow's Schedule; title + chevron → full screens

**Student / parent tabs:** Home · Courses · Messages · More  

**Student / parent More:** Profile · Set photo · Settings · Sign out · Announcements · Grades · Attendance · Homework · Timetable  

**Teacher tabs:** Home · Courses · Messages · More  

**Teacher More / actions:** same as student plus My classes; circular FAB when opening Homework to add assignments. Timetable defaults to the teacher’s own sessions across sections; a scope picker can switch to a section’s full timetable.

Teacher homework detail: edit, attachments, comments, per-student completion status. Class detail: enrolled students + upcoming sessions for courses they teach. Search on list pages (homework, courses, classes, timetable, messages, grades, attendance, announcements).

**Take attendance:** teachers/admins call `POST /attendance/sessions` with full roster statuses (PRESENT/ABSENT/LATE/EXCUSED). One session per section per calendar day; re-save replaces all records. Admin UI: `AttendanceTakePage`. Mobile: `TakeAttendanceScreen` from staff `AttendanceScreen`.

Lesson/assignment detail screens support attachments + comments; teachers edit chapter/lesson/assignment fields and upload materials.

### Theming / branding / font

- School branding from `GET /schools/mine` (cached in SharedPreferences)
- Light / dark / system via `ThemeController`
- Font scale via `MediaQuery.textScaler` + `FontSizePicker`

### i18n

ARB templates: English (source), Arabic, French. Generated `AppLocalizations`.

### API client

`ApiClient` in `api.dart`: stores access/refresh in SharedPreferences; Bearer on requests; base URL from `config.dart`. Successful GET JSON responses are cached in SharedPreferences (LRU, size-capped - no `path_provider` dependency for offline mode). Pages still refresh from the network when opened; if the server is unreachable, the last cached body for that path is returned and a light offline banner is shown. Mutations are not queued offline.

**Lists:** pass `limit` + `offset` (or chat `before` cursor) and honor `hasMore` with load-more / infinite scroll. Do not use `getAllPages` for on-screen lists (see **§5 List pagination**).

---

## 5. Cross-cutting

### List pagination (required)

School data grows without a fixed upper bound (users, assignments, grades, courses, sessions, messages, audit, moderation). **Every list that can grow with school size must be paginated end-to-end:** API → admin UI controls → mobile UI controls. Shipping API-only caps, admin-only paging of a dump, or mobile `getAllPages` walks is incomplete and rejected in review.

#### When it applies

| Applies | Does not apply (`OK_SMALL`) |
|---------|-------------------------------|
| School-wide or role-wide directories (users, classes/groups, courses, assignments, grades directories, announcements, attendance history, schedule sessions, conversations, audit, moderation feeds) | One class roster, one student’s grade sheet, one course curriculum tree, parent `my-children`, semester catalog, org branch list, blocked-words dictionary |
| Nested collections returned with a list that can explode (e.g. “upcoming assignments for every course”) | Single-resource detail includes that are inherently tiny (e.g. one enrollment’s class) |
| Admin CSV **exports** may remain full dumps, but must be explicit export endpoints - never the interactive list API | Form pickers may walk pages via a capped helper (`listAll` with max pages) only after the list API itself is paginated |

Date windows (e.g. schedule ≤62 days) **narrow** scope; they do **not** replace a row `limit` / page.

#### API contract (offset style - default)

Mirror `UsersService.findAll` / `HomeworkService.list`:

1. Query DTO: `limit` (`@Min(1) @Max(100)`, default **50**), `offset` (`@Min(0)`, default **0**), plus optional `q` / filters / `sort` / `dir`.
2. Apply filters **before** `limit`/`offset`; run a scoped `count` (or equivalent) in parallel with the page query.
3. Response shape:

```json
{
  "items": [],
  "total": 0,
  "hasMore": false,
  "limit": 50,
  "offset": 0
}
```

Use a domain key for the array when clearer (`users`, `assignments`, …) but always include `total`, `hasMore`, `limit`, `offset`.

4. Clamp `limit` in the service (`Math.min(Math.max(limit ?? 50, 1), 100)`), never trust the client alone.
5. **Forbidden:** unbounded `.all()` on school-scoped collections; a bare `.limit(N)` with **no** `offset`/`hasMore` (silent truncation); returning only the first page and pretending it is the full set.

#### API contract (cursor style - feeds / chat)

For newest-first timelines (e.g. `MessagesService.listMessages`): `limit` + opaque cursor (`before` id/timestamp), fetch `limit + 1`, set `hasMore`, return the page in display order. Same client obligation: load-older control wired to `hasMore`.

#### Admin (`apps/admin`)

| Do | Do not |
|----|--------|
| Use `useServerListQuery` + `api.*.list({ limit, offset, q, … })` for every growing list screen | Fetch the whole list (or a hard-capped slice) then page with `useListQuery` only |
| Show total + prev/next (or equivalent) from server `total` / `hasMore` | Hide that more rows exist when the API capped the result |
| Keep form pickers on paginated search or a **bounded** `listAll` walker over a paginated API | Call unbounded `classes.list()` / `courses.list()` / `grades.listStudents()` as the list screen source of truth |

Reference screens: `UsersPage`, `HomeworkPage` + `hooks/useServerListQuery.ts`.

#### Mobile (`apps/mobile`)

| Do | Do not |
|----|--------|
| Request `limit` (and `offset` or `before`) on every growing list | Call list endpoints with no paging params and hope the API cap is “enough” |
| Infinite scroll / “load more” driven by `hasMore` (see `chat_screen.dart`, `new_message_screen.dart`) | Use `ApiClient.getAllPages` to populate an on-screen list or calendar (walks up to thousands of rows) |
| Reset offset when search/filter changes | Append pages without checking `hasMore` |

`getAllPages` is reserved for rare offline/export-style needs with a hard `maxPages` - not default list UX.

#### End-to-end checklist (new or changed lists)

A list feature is done only when **all** of the following are true:

1. **API** - DTO + service page (`limit`/`offset` or cursor) + `total`/`hasMore`; service test covers second page / empty page / clamp.
2. **Admin** - if admins see the list: `useServerListQuery` (or equivalent) with visible paging controls.
3. **Mobile** - if mobile sees the list: paged fetch + load-more/infinite scroll honoring `hasMore`.
4. **Docs** - endpoint group / client notes in this file updated; close or add a line in [`GAPS.md`](GAPS.md) if remediating debt.

Reference implementations: `UsersService.findAll`, `HomeworkService.list`, `MessagesService.listMessages` / `contacts`, admin `UsersPage` / `HomeworkPage`, mobile `chat_screen.dart` / `new_message_screen.dart`.

#### Known debt

School-wide directories and scroll feeds are paginated end-to-end (see [`GAPS.md`](GAPS.md) `X1`). Acceptable leftovers: form-picker `listAll`/`getAllPages`, per-class roster dumps, contacts assemble cap, homework `focus` / course unfinished assemble caps, dashboard chart aggregates. Do not copy hard-cap-without-`hasMore` or on-screen `getAllPages` patterns.

### Auth roles matrix (who uses what)

| Capability | Admin web | Mobile | API notes |
|------------|-----------|--------|-----------|
| School branding | ✓ | Read (theme) | Patch mine = ADMIN / ORG_ADMIN |
| Org branches | ✓ list/create/switch | - | List = ADMIN+; create/switch = ORG_ADMIN |
| Users / classes admin | ✓ | - | ADMIN / ORG_ADMIN (active school) |
| Dashboard stats | ✓ | - | ADMIN / ORG_ADMIN |
| Semesters CRUD | ✓ | - | Write = ADMIN |
| Attendance write | Take-roll UI | Take-roll UI | Sessions = ADMIN/TEACHER |
| Announcements write | ✓ | Teachers | ADMIN/TEACHER |
| Grades write | ✓ | Teachers | ADMIN/TEACHER |
| Assignments create | ✓ | Teachers | ADMIN/TEACHER |
| Focus / homework complete | - | Students/parents (+ teachers) | Completion multi-role |
| Assignment edit + attach | ✓ | Teachers | Attachments optional |
| Student submission attach | - | Students/parents | `SUBMISSION` → `AssignmentCompletion` |
| Comments on lesson/chapter/assignment | Moderation UI | Students/parents/teachers | Flat list; hidden filtered; EN/FR/AR blocklist on write |
| Courses / schedule read | - | Students/parents (+ teachers via drawer) | Parents use `childId` |
| Messages (1:1) | Moderation UI | Students & teachers | Admin: school-scoped hide/delete; participants see visible only |
| Parent child switcher | - | Parents | `/classes/my-children` |

### Localization

| Client | Locales | Mechanism |
|--------|---------|-----------|
| Admin | en, ar, fr | i18next JSON + RTL for ar |
| Mobile | en, ar, fr | Flutter ARB + generated localizations |

### Theming

Both clients apply school **primary/secondary** colors from the API and support **system / light / dark**. Mobile also exposes **font scale**. Defaults match seed branding (`#CCEABC`, `#FDCC9D`).

### Security

Authorization, tenant scoping, auth hardening, uploads, and HTTP defaults are defined in **§8. Security & authorization**. Clients never replace API checks.

---

## 6. Libraries & techniques

### API

| Library / technique | Why |
|---------------------|-----|
| NestJS modules/controllers | Clear domain boundaries, DI |
| Prisma | Type-safe schema + migrations; SQLite for zero-ops local |
| Passport JWT + bcryptjs | Stateless access tokens + hashed passwords |
| RefreshToken table | Revocable long-lived sessions (hash at rest; expose logout - §8) |
| Multer (memory) + local `uploads/` | Optional attachments; keep `@nestjs/platform-express` / multer patched; MIME allowlists required (§8) |
| class-validator / ValidationPipe | DTO validation at the edge |
| `@Roles` + RolesGuard | Declarative RBAC; not a substitute for school/enrollment checks |
| `teacherOwnsClassOrCourse` | Shared teacher class-ownership Prisma filter (`common/teacher-access.ts`) |
| `isAdminRole` | Shared ADMIN / ORG_ADMIN check (`common/roles.ts`) |
| Helmet + tight CORS | Security headers and allowlisted origins in non-local deploys (§8) |
| ConfigModule | Env-based secrets and JWT TTL; fail closed without `JWT_SECRET` |
| Paginated list DTOs | `limit`/`offset` (or cursor) + `total`/`hasMore` on growing collections (§5) |

### Admin

| Library / technique | Why |
|---------------------|-----|
| Vite + SWC | Fast HMR / build |
| React 19 + Router 7 | SPA pages with nested layout |
| Tailwind 4 | Utility styling + CSS variables for brand/theme |
| i18next | JSON locales + RTL |
| Vite `/api` proxy | Same-origin API in dev without CORS friction |
| localStorage tokens | Current admin session storage - XSS-sensitive; API remains source of truth (§8) |
| `useServerListQuery` | Server `limit`/`offset`/`total` list screens (Users, Homework) - required for growing lists (§5) |

### Mobile

| Library / technique | Why |
|---------------------|-----|
| Flutter Material | Cross-platform UI |
| http | Thin REST client (JSON + multipart upload/download) |
| file_picker / path_provider | Pick and cache attachment files locally |
| shared_preferences | Tokens, locale, theme, font, branding cache |
| flutter_localizations + ARB | Official i18n pipeline |
| PageView + floating glass nav | Swipeable tabs with keep-alive |
| More tab (avatar) | Secondary navigation without crowding tabs |
| ChangeNotifier controllers | Locale / theme / branding / font / avatar without heavy state libs |
| Paged list / chat fetches | `limit` + `offset`/`before` + `hasMore` load-more (contacts, chat) - required for growing lists (§5) |

### Shared package

| Item | Why |
|------|-----|
| `@eschool/shared` | Shared `Role` / assignment focus types for future client alignment |

---

## 7. Dev workflow

### Database

```bash
# Optional Postgres
docker compose up -d
# Then point DATABASE_URL at Postgres and set provider = "postgresql"
```

Default: leave SQLite in `.env` / schema.

### API

```bash
cd apps/api
cp .env.example .env
npm install          # or from repo root: npm install
npx prisma migrate dev
npm run seed
npm run start:dev    # http://localhost:3000/api/v1
```

From root: `npm run api`, `npm run seed`, `npm run db:migrate`.

### Admin

```bash
cd apps/admin
npm install
npm run dev          # http://localhost:5173  (proxies /api → :3000)
```

From root: `npm run admin`. Override API with `VITE_API_URL` if needed.

### Mobile

```bash
cd apps/mobile
flutter create . --project-name eschool_mobile   # if platform folders missing
flutter pub get
flutter run
# Android emulator example:
flutter run --dart-define=API_BASE=http://10.0.2.2:3000/api/v1
```

Ensure the API is running. Local CORS may reflect any origin for convenience; **production must use an allowlist** (see §8).

---

## 8. Security & authorization

Standing rules for API and clients. Prefer short, enforceable checks in services over relying on controllers alone. Patterns below reflect lessons from the 2026-10 security scan; H1–H6 remediations landed in [PR #2](https://github.com/jaafar-k/eschool/pull/2). Auth throttling / multer upgrades (H8/H9) may still be in flight - treat the rules as required either way.

### Tenant boundary (school / org)

| Rule | Detail |
|------|--------|
| **Actor school is authoritative** | Persist and filter with `actor.schoolId` from `@CurrentUser()` / JWT-validated user. **Must not** trust client-supplied `schoolId` to choose another tenant. |
| **Reject foreign `schoolId` on writes** | On admin create/update (e.g. users), if a DTO carries `schoolId` and it differs from `actor.schoolId`, reject (`ForbiddenException`). Always write `actor.schoolId`. |
| **List endpoints stay scoped** | Admin school/branch listing must be limited to the actor’s school or (for `ORG_ADMIN`) schools in `actor`’s organization - never unscoped `findMany` across the DB. See `SchoolsService.listBranches`. Growing lists must also be **paginated** (§5 List pagination) - tenant scope alone is not enough. |
| **ORG_ADMIN stays org-scoped** | Branch create/switch must verify the target school’s `organizationId` matches the actor’s. Active campus is still `User.schoolId`; data queries remain school-scoped after switch. |

### Query filters must not override viewer scope (IDOR)

List/detail filters such as `classId`, `classGroupId`, `courseId`, or `childId` **must only narrow** an already-authorized set.

| Role | Allowed scope helpers |
|------|------------------------|
| Student / parent | Enrollment / `ParentLink` (e.g. `classIdsForStudent`, `classIdsForViewer`, `resolveStudentId`) |
| Teacher | `teacherOwnsClassOrCourse(actor.id)` plus `schoolId: actor.schoolId` (`common/teacher-access.ts`) |
| Admin / org admin | `schoolId: actor.schoolId` (or org-scoped branch APIs only) |

**Must not** build `where` from viewer scope and then replace it with `where.classId = query.classId` (or similar). Validate membership first; intersect or reject. Same pattern applies to announcements, assignments, grades, schedule, and any new list API.

### Mutations: ownership, enrollment, admin school checks

- **Teachers creating/editing class-bound resources** (courses, assignments, announcements, attendance sessions, etc.) **must** pass `teacherOwnsClassOrCourse` (or equivalent) for the target class - same-school alone is not enough.
- **Force teacher identity where it confers access:** on course create, teachers **must** get `teacherId = actor.id` (cannot assign another teacher to gain ownership).
- **Admin is not global:** attachment/comment (and similar) update/delete for admins **must** still go through school-scoped access helpers (`assertCanView` / `assertCanAccess` style), not “admin ⇒ skip checks”.
- **Bulk or multi-id writes** (e.g. attendance `studentId`s) **must** verify each id is enrolled in the target class (and thus the actor’s school) after the class-level access check.
- **Parent actions** **must** verify `ParentLink` before acting as a child (`childId` / `studentId`).

### Auth hardening

| Rule | Where |
|------|--------|
| **No hardcoded JWT secret fallback** | `apps/api/src/auth/jwt.strategy.ts` (and any `JwtService` sign path) **must** require `JWT_SECRET`; fail boot or refuse to sign if unset. |
| **Rate-limit login and refresh** | `POST /auth/login` and `POST /auth/refresh` **must** be throttled (e.g. Nest Throttler on `AuthController` / global guard). |
| **Refresh tokens** | Prefer store **hashed** tokens; keep rotation on refresh; expose **logout/revoke** that deletes the caller’s refresh row(s). |
| **Password policy** | Prefer stronger minimums than demo seed length for real deployments; keep bcrypt cost appropriate for school PII. |
| **RolesGuard caveat** | Omitting `@Roles` allows any authenticated user. That is intentional for multi-role reads - **services must still authorize**. Do not add unused always-true guard stubs. |
| **Clients are not the security boundary** | Admin UI role gates (`auth.tsx`) and mobile role routing are UX only; the API enforces access. |

### Uploads & dependencies

- Attachment upload **must** enforce a **MIME / extension allowlist** in addition to size limits (do not trust client `mimetype` alone). Logo uploads already use an allowlist pattern in `SchoolsService` - mirror that for general attachments.
- Keep **`multer` / `@nestjs/platform-express`** on patched versions; authenticated upload endpoints are DoS-sensitive.
- Run `npm audit` on workspace changes; upgrade Prisma when advisories land in the tooling chain.
- Prefer `Content-Disposition: attachment` on downloads (already used) so stored files are not executed inline.

### HTTP surface (CORS, headers, tokens)

| Rule | Detail |
|------|--------|
| **CORS** | Local may use reflective origins for Flutter/web demos. **Deployed API refuses to boot** without `CORS_ORIGIN` allowlist (`requireCorsOriginsForDeploy` in `main.ts`) - never ship `origin: true` + `credentials: true` in prod. |
| **Security headers** | API (and any static admin host) **should** use Helmet (or equivalent): CSP, `X-Content-Type-Options`, HSTS where TLS is terminated, etc. |
| **Token storage** | Admin access token in `localStorage`; refresh in httpOnly cookie (Origin checked via `CORS_ORIGIN`). Mobile uses body refresh tokens in `SharedPreferences`. XSS can still steal the access token — keep CORS strict and prefer short access TTL. |
| **User-controlled URLs** | Fields like `logoUrl` **must** allowlist schemes (`https:` / same-origin `/…`); reject arbitrary schemes. |

### Local / demo hygiene

- Seed passwords and login prefills are **demo-only**; never ship them as production defaults.
- `docker-compose.yml` Postgres password and published `5432` are for local use; **must not** expose that stack unchanged on a reachable host.
- `.env.example` may show placeholder secrets; real deploys use unique strong values. Prefer documenting unused env vars (e.g. refresh uses opaque DB tokens, not `JWT_REFRESH_SECRET`) so operators are not misled.

### Checklist for new endpoints

1. Guard with `JwtAuthGuard` (+ `@Roles` when the set of roles is closed).
2. Derive tenant from `actor.schoolId` (org APIs: org membership).
3. Build viewer scope first; treat query IDs as optional **narrowing** only.
4. For teachers, require `teacherOwnsClassOrCourse` on class-bound writes.
5. For multi-id payloads, validate each id against enrollment/ownership.
6. Add focused service tests for foreign school / foreign class rejection (same style as H1–H6 specs).
7. If the endpoint returns a **growing collection**: paginate per **§5 List pagination** (API `limit`/`offset` or cursor + `hasMore`/`total`, admin `useServerListQuery`, mobile load-more). No unbounded `.all()`, no silent hard cap, no client-only paging of a full dump.

---

## Related

- Root [README.md](../README.md) - quick start and demo accounts
- [CHANGELOG.md](../CHANGELOG.md) - shipped changes
- [GAPS.md](GAPS.md) - open feature gaps / build plan
- [DESIGN.md](DESIGN.md) - shared UI design system
- Prisma schema: `apps/api/prisma/schema.prisma`
- Seed: `apps/api/prisma/seed.ts`
- Security remediation (IDOR / cross-tenant): [PR #2](https://github.com/jaafar-k/eschool/pull/2)
