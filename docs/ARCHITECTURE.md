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
| `UsersModule` | `users` | Admin user CRUD |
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
| `PrismaModule` | — | Shared Prisma client |

Cross-cutting: `common/` — `JwtAuthGuard`, `RolesGuard`, `@Roles()`, `@CurrentUser()`.

### Auth & roles

- **Roles enum:** `ADMIN` | `ORG_ADMIN` | `TEACHER` | `PARENT` | `STUDENT`
- **`ORG_ADMIN`:** organization-level admin; `RolesGuard` treats them as satisfying any `@Roles(ADMIN)` endpoint. They may create branches and switch active `User.schoolId` within their org (JWT strategy reloads user from DB each request, so switch takes effect immediately).
- **Login** `POST /auth/login` → access JWT (payload: `sub`, `email`, `role`) + opaque refresh token (DB, ~7 days)
- **Refresh** `POST /auth/refresh` rotates refresh token
- **Me** `GET /auth/me` (JWT required)
- Endpoints use `@UseGuards(JwtAuthGuard, RolesGuard)`; missing `@Roles` means any authenticated role may call (service still scopes by school/role). Prefer `isAdminRole()` in services for ADMIN/ORG_ADMIN checks.

### Domain models (Prisma)

| Area | Models | Notes |
|------|--------|-------|
| Organization / branches | `Organization`, `School` | Org owns many campus `School` rows (`organizationId`, optional `code`/`area`). All tenant data is scoped by `School.id` (`schoolId`) |
| School / branding | `School` | `name`, `timezone`, `logoUrl`, `primaryColor`, `secondaryColor`, `code`, `area` |
| Users | `User`, `RefreshToken` | Scoped by `schoolId`; bcrypt password hash |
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
| Users | `GET|POST /users`, `GET|PATCH /users/:id` (admin) |
| Classes | `GET|POST /classes`, `GET|POST /classes/groups`, enrollments, `GET /classes/my-children` (parent), parent-links |
| Assignments | `GET /assignments/focus`, list/create/patch, `GET …/:id`, `GET …/:id/students`, `PATCH …/completion`, `PATCH …/grade` (MANUAL), question CRUD `POST …/:id/questions` + `PATCH/DELETE …/questions/:id`, `POST …/:id/quiz/submit` (AUTO) |
| Courses | `GET /courses`, `GET /courses/:id`, create + `PATCH` course/chapter/lesson, nested create chapters/lessons |
| Attachments | `GET /attachments?targetType&targetId`, `POST /attachments` (multipart), `GET …/:id/download`, `DELETE …/:id` |
| Comments | `GET /comments?targetType&targetId`, `POST /comments`, `PATCH|DELETE …/:id`, admin `GET /comments/moderation`, `PATCH …/:id/visibility`, `GET /comments/moderation/blocked-words` |
| Schedule | `GET|POST /schedule` |
| Attendance | `POST /attendance/sessions` (upsert by class+day), `GET /attendance`, `DELETE` / bulk-delete |
| Announcements | `GET|POST /announcements`, `GET|PATCH|DELETE /announcements/:id`, bulk-delete |
| Grades | `GET|POST /grades` |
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

Seeds **Sunrise Academy** org with two campuses: **Downtown (DTN)** (full demo data) and **North (NTH)** (branch-admin only). Downtown also gets extra students per class, courses/chapters/lessons, schedule, grades, assignments, sample DMs, branding colors (`#1A6B7A` / `#E07A5F`), plus sample lesson/assignment/submission attachments and comments (tiny `.txt` files under `uploads/`).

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
| `/messages` | Message moderation (hide / unhide / delete, blocklist view) |
| `/branding` | School name, colors, logo upload (+ optional URL) |

### UX cross-cuts

- **i18n:** `eschool_lang` in localStorage; Arabic sets `dir=rtl`
- **Dark mode:** `eschool_theme` (`system` \| `light` \| `dark`); `html.dark` class
- **Branding:** `--brand-primary` / `--brand-secondary` from school; sidebar uses primary

---

## 4. Mobile (`apps/mobile`)

### Stack

- **Flutter** (SDK ≥3.3), Material 3
- **UI:** [DESIGN.md](./DESIGN.md) — tokens in `lib/theme.dart` (`AppColors`, `AppSpace`, `DenseListRow`, …)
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
| `STUDENT` / `PARENT` | `StudentParentHome` — shared shell; parents pick child via `/classes/my-children` |
| `TEACHER` | `TeacherHome` |
| `ADMIN` | Message: use web admin panel |

### Navigation pattern

- **Bottom tabs** + **PageView** (swipe between tabs, `KeepAlivePage`)
- **End drawer (hamburger)** for secondary features
- **Settings** (push): language, theme, font scale

**Student / parent tabs:** Dashboard · Homework · Courses · Timetable · Messages  

**Student / parent drawer:** Settings · Grades · Attendance · Announcements · Sign out  

**Teacher tabs:** Home · Homework · Courses · Timetable · Messages  

**Teacher drawer / actions:** My classes · Settings · Grades · Attendance (session list + take-roll FAB) · Announcements · Sign out; FAB on Homework to add assignments. Timetable defaults to the teacher’s own sessions across sections; a scope picker can switch to a section’s full timetable.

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

`ApiClient` in `api.dart`: stores access/refresh in SharedPreferences; Bearer on requests; base URL from `config.dart`. Successful GET JSON responses are cached in SharedPreferences (LRU, size-capped — no `path_provider` dependency for offline mode). Pages still refresh from the network when opened; if the server is unreachable, the last cached body for that path is returned and a light offline banner is shown. Mutations are not queued offline.

---

## 5. Cross-cutting

### Auth roles matrix (who uses what)

| Capability | Admin web | Mobile | API notes |
|------------|-----------|--------|-----------|
| School branding | ✓ | Read (theme) | Patch mine = ADMIN / ORG_ADMIN |
| Org branches | ✓ list/create/switch | — | List = ADMIN+; create/switch = ORG_ADMIN |
| Users / classes admin | ✓ | — | ADMIN / ORG_ADMIN (active school) |
| Dashboard stats | ✓ | — | ADMIN / ORG_ADMIN |
| Semesters CRUD | ✓ | — | Write = ADMIN |
| Attendance write | Take-roll UI | Take-roll UI | Sessions = ADMIN/TEACHER |
| Announcements write | ✓ | Teachers | ADMIN/TEACHER |
| Grades write | ✓ | Teachers | ADMIN/TEACHER |
| Assignments create | ✓ | Teachers | ADMIN/TEACHER |
| Focus / homework complete | — | Students/parents (+ teachers) | Completion multi-role |
| Assignment edit + attach | ✓ | Teachers | Attachments optional |
| Student submission attach | — | Students/parents | `SUBMISSION` → `AssignmentCompletion` |
| Comments on lesson/chapter/assignment | Moderation UI | Students/parents/teachers | Flat list; hidden filtered; EN/FR/AR blocklist on write |
| Courses / schedule read | — | Students/parents (+ teachers via drawer) | Parents use `childId` |
| Messages (1:1) | Moderation UI | Students & teachers | Admin: school-scoped hide/delete; participants see visible only |
| Parent child switcher | — | Parents | `/classes/my-children` |

### Localization

| Client | Locales | Mechanism |
|--------|---------|-----------|
| Admin | en, ar, fr | i18next JSON + RTL for ar |
| Mobile | en, ar, fr | Flutter ARB + generated localizations |

### Theming

Both clients apply school **primary/secondary** colors from the API and support **system / light / dark**. Mobile also exposes **font scale**. Defaults match seed branding (`#1A6B7A`, `#E07A5F`).

---

## 6. Libraries & techniques

### API

| Library / technique | Why |
|---------------------|-----|
| NestJS modules/controllers | Clear domain boundaries, DI |
| Prisma | Type-safe schema + migrations; SQLite for zero-ops local |
| Passport JWT + bcryptjs | Stateless access tokens + hashed passwords |
| RefreshToken table | Revocable long-lived sessions |
| Multer (memory) + local `uploads/` | Optional attachments without cloud storage |
| class-validator / ValidationPipe | DTO validation at the edge |
| `@Roles` + RolesGuard | Declarative RBAC |
| ConfigModule | Env-based secrets and JWT TTL |

### Admin

| Library / technique | Why |
|---------------------|-----|
| Vite + SWC | Fast HMR / build |
| React 19 + Router 7 | SPA pages with nested layout |
| Tailwind 4 | Utility styling + CSS variables for brand/theme |
| i18next | JSON locales + RTL |
| Vite `/api` proxy | Same-origin API in dev without CORS friction |
| localStorage tokens | Simple JWT session for admin |

### Mobile

| Library / technique | Why |
|---------------------|-----|
| Flutter Material | Cross-platform UI |
| http | Thin REST client (JSON + multipart upload/download) |
| file_picker / path_provider | Pick and cache attachment files locally |
| shared_preferences | Tokens, locale, theme, font, branding cache |
| flutter_localizations + ARB | Official i18n pipeline |
| PageView + NavigationBar | Swipeable tabs with keep-alive |
| End drawer | Secondary navigation without crowding tabs |
| ChangeNotifier controllers | Locale / theme / branding / font without heavy state libs |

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

Ensure the API is running and CORS remains enabled (`origin: true` in `main.ts`).

---

## Related

- Root [README.md](../README.md) — quick start and demo accounts
- [CHANGELOG.md](../CHANGELOG.md) — shipped changes
- [GAPS.md](GAPS.md) — open feature gaps / build plan
- [DESIGN.md](DESIGN.md) — shared UI design system
- Prisma schema: `apps/api/prisma/schema.prisma`
- Seed: `apps/api/prisma/seed.ts`
