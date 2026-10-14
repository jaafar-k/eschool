# Changelog

All notable changes to eSchool are documented here.

Format: newest first. When closing an item from [`docs/GAPS.md`](docs/GAPS.md), add an entry here and update architecture/design docs if needed.

---

## Unreleased

### Added

- **CSV import / export (GAPS T4):** Admin export/import for users (`GET/POST /users/export|import`), enrollments (`/classes/enrollments/export|import`), and grades (`/grades/export|import`). School-scoped; user import limited to STUDENT/TEACHER/PARENT; passwords never exported.
- **Audit activity log (GAPS T5):** `AuditLog` model; `GET /audit-logs` (ADMIN); admin `/audit` page. Logs user/enrollment/grade writes and CSV import/export (counts only - no passwords/CSV bodies).
- **Messaging moderation (GAPS A2):** Admin `/messages` school-wide DM feed (filter visibility, search, hide/unhide/delete). API: `GET /messages/moderation`, `PATCH /messages/:id/visibility`, `DELETE /messages/:id`, blocked-words catalog. `Message.hiddenAt` / `hiddenById`. Send rejects shared EN/FR/AR blocklist; participants no longer see hidden messages in threads or conversation previews.
- **Quiz retries:** Teachers set `Assignment.maxRetries` (extra attempts after the first) on AUTO/MIXED MC & T&F quizzes. Completions track `attemptCount`; submit allows retakes until exhausted. Mobile create/edit + student “Try again”; admin homework create/detail field.
- **Auto-graded quizzes (GAPS M7 Phase A):** `QuizQuestion` / `QuizOption` / `QuizAnswer` (MC + TRUE_FALSE). Opt-in `gradingMode: AUTO`. API question CRUD + `POST /assignments/:id/quiz/submit` auto-scores. Mobile: teacher adds questions on AUTO tests; student answers + sees score/correctness after submit. Max score syncs from question points.
- **Manual assignment grading (GAPS M7 Phase B):** Optional `Assignment.gradingMode` (`NONE` default \| `MANUAL`) + `maxScore`. Completions gain `submissionText`, `score`, `feedback`, `gradedAt`. API `PATCH /assignments/:id/grade`; completion patch accepts text. Admin homework create/detail grading controls + roster score/feedback. Mobile: student note + score/feedback; teacher taps student to grade. Seed Forces worksheet is MANUAL /10 with demo submission.
- **Multi-school branches (GAPS M2):** `Organization` owns campus `School` rows (`organizationId`, `code`, `area`). Role `ORG_ADMIN` (inherits ADMIN via `RolesGuard` / `isAdminRole`). API: `GET /schools` (org-scoped branches), `POST /schools` (create branch), `POST /schools/active` (switch `User.schoolId`). Admin: `/branches` page + sidebar active-branch select; login allows ORG_ADMIN. Seed: Sunrise Academy with Downtown (DTN) + North (NTH); `admin@eschool.test` = ORG_ADMIN, `branch-admin@eschool.test` = North ADMIN.
- **Comments moderation (GAPS A3, admin):** `/comments` moderation UI (filter by visibility/type, search, hide/unhide/delete). API: `GET /comments/moderation`, `PATCH /comments/:id/visibility`, blocked-words catalog; `Comment.hiddenAt` / `hiddenById`. Create/edit rejects EN/FR/AR blocklist matches; non-admins no longer see hidden comments.
- **Branding logo upload (GAPS T6):** `POST/DELETE /schools/mine/logo` (ADMIN); public `GET /api/v1/public/logos/:filename`; admin BrandingPage file upload/clear; optional external URL kept. Mobile resolves API-relative logo paths.
- **Announcements edit (GAPS T3):** API `GET` + `PATCH /announcements/:id`; admin `/announcements/:id/edit` (create form reused).
- **Homework admin depth (GAPS T1):** `/homework/:id` detail - edit metadata + expected minutes, steps CRUD, per-student completion overview/toggle. Create + list support expected minutes; title links to detail.
- **Curriculum admin (GAPS A1):** `/courses/:id/curriculum` - add/edit chapters and lessons (title, description). Linked from courses list and course edit. Uses existing `POST/PATCH` chapter & lesson API (no delete yet).
- **Take attendance (GAPS A4 / M3):**
  - Admin: `/attendance/take` - pick section + date, mark PRESENT/ABSENT/LATE/EXCUSED, save via `POST /attendance/sessions` (upsert). List page “Take attendance” CTA and per-row Retake.
  - Mobile teachers: session list (class, date, status counts) + FAB take-roll screen; tap session to retake. Students/parents keep record history view.

### Docs

- Added living feature-gap plan [`docs/GAPS.md`](docs/GAPS.md) (verified 2026-10-01) and this changelog; linked from README and architecture.
- Closed from the prior “missing” list after audit: users edit/deactivate, classes roster/unenroll/progress, grades edit/delete, bulk delete, mobile homework depth, mobile multi-target attachments + preview.

---

## 2026-09 (session highlights)

Mobile and admin work from recent sessions (not exhaustive; see git history for full detail):

- Mobile homework calendar: filter sheet (day/week/month + unfinished-only for students).
- Mobile teacher timetable: own sessions vs section; calendar day default with optional week; denser week grid overflow fix.
- Admin schedule: teacher filter.
- Offline mobile list cache via SharedPreferences (avoids path_provider plugin gap).
- Teacher mobile drawer: Timetable vs My classes.
