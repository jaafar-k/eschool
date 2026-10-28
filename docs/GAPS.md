# eSchool - open feature gaps

> **Living plan.** When adding a feature request, put it here. When shipping it, **remove or check it off here**, add an entry to [`CHANGELOG.md`](../CHANGELOG.md), and update [`ARCHITECTURE.md`](ARCHITECTURE.md) / [`DESIGN.md`](DESIGN.md) if models, APIs, or UI patterns changed.
>
> Last verified against the codebase: **2026-10-01**.

Status legend: **MISSING** · **PARTIAL** (API and/or one client exists; named client still thin) · ~~DONE~~ (removed from this file when closed)

---

## How to maintain this file

1. **Discover / request** → add under the right priority section with a one-line scope.
2. **Ship** → delete the item (or move a one-liner to CHANGELOG “Done previously” only if useful).
3. **Always with a ship:**
   - `CHANGELOG.md` - what changed for users/devs
   - `docs/ARCHITECTURE.md` - modules, models, endpoints, clients
   - `docs/DESIGN.md` - if visual/interaction patterns changed

---

## Already done (do not re-plan)

Verified present; **not** open work:

| Area | What exists |
|------|-------------|
| Users | Admin create, list, edit, deactivate (`/users/:id/edit`) |
| Classes | Edit group/section, roster, unenroll, student progress |
| Grades | Create, list, edit, delete, student grade sheet |
| Semesters | CRUD + bulk delete |
| Bulk delete | Admin multi-select + API `*/bulk-delete` on most resources |
| Homework (mobile + API) | Steps, `expectedMinutes`, per-student status / completion |
| Attachments (mobile + API) | `LESSON` / `ASSIGNMENT` / `STEP` / `SUBMISSION` + in-app preview |
| Schedule holidays | Holiday CRUD on timetable |
| Messaging (mobile) | 1:1 DMs student ↔ teacher |
| Comments (mobile + API) | On lesson / chapter / assignment |
| **Take attendance (A4 / M3)** | Admin `/attendance/take` + teacher mobile take-roll; upsert via `POST /attendance/sessions` |
| **Chapters / lessons admin (A1)** | Admin `/courses/:id/curriculum` - create/edit chapters and lessons |
| **Homework admin depth (T1)** | `/homework/:id` - expected minutes, steps CRUD, per-student completion |
| **Announcements edit (T3)** | `GET/PATCH /announcements/:id` + admin `/announcements/:id/edit` |
| **Branding logo upload (T6)** | `POST/DELETE /schools/mine/logo` + public `GET /public/logos/:file`; BrandingPage upload |
| **Comments moderation (A3)** | Admin `/comments` - hide/unhide/delete; EN/FR/AR blocklist on create/edit |
| **CSV import / export (T4)** | Users, enrollments, grades: admin Export/Import CSV (school-scoped; no admin roles via import) |
| **Audit activity log (T5)** | `AuditLog` model; `GET /audit-logs`; admin `/audit`; hooks on user/enrollment/grade writes + CSV |
| **Messaging moderation (A2)** | Admin `/messages` - school-wide DM feed; hide/unhide/delete; same blocklist on send |
| Schedule UX / offline | Homework calendar filters; teacher timetable scope (own sessions vs section) + week view; offline GET cache via SharedPreferences + offline banner |

---

## P0 - Admin major gaps

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| - | *(none open)* | - | A2 messaging moderation shipped. |

---

## P1 - Thin / incomplete existing pages

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| X1 | **Server-side list pagination (end-to-end)** | DONE | Standard locked in [`ARCHITECTURE.md`](ARCHITECTURE.md) §5. School-wide directories + feeds paginated API↔admin↔mobile. **Acceptable leftovers (not blockers):** `getAllPages`/`listAll` for form pickers only; per-class roster / assignment-students dumps (class-scoped); contacts assemble cap 500; homework `focus` bucket caps; unfinished-assignment assemble cap on course list; dashboard chart ID materialization. |
| T2 | **Attachments in admin** | PARTIAL | Admin uploads for homework only; no lesson/step/submission attach in admin; no in-app preview (download only). Mobile already covers multi-target + preview. |

*Cross-cutting deletes:* most entities already support delete/deactivate. Remaining delete gaps fold into chapter/lesson delete.

---

## P2 - Medium priority product

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| M1 | **Audit logs & privacy controls** | MISSING | COPPA/GDPR-style consent, data export/delete subject rights. Builds on T5. |
| M2 | **Multi-school / district admin** | DONE | `Organization` + campus `School` branches; `ORG_ADMIN` create/switch; admin `/branches` + sidebar switcher. Branch data stays isolated via `schoolId`. |
| M4 | **Group messaging / class channels** | MISSING | Schema is 1:1 only (`participantAId` / `participantBId`). |
| M5 | **Calendar events** | PARTIAL | Timetable + holidays exist. Missing exams, PT meetings, school events on calendar. |
| M6 | **Leave / absence requests** | MISSING | Parent submit → teacher/admin approve. `EXCUSED` status exists on attendance only. |
| M7 | **Online quizzes / graded submissions** | PARTIAL | **Phase A+B done:** optional `gradingMode` `NONE` (default) \| `MANUAL` \| `AUTO` \| `MIXED`. MANUAL: text/file + teacher score. AUTO: `QuizQuestion`/`QuizOption`/`QuizAnswer` (MC + TRUE_FALSE), `POST …/quiz/submit` auto-scores. Mobile teacher authoring + student take. **Still missing:** gradebook sync, SHORT answers, question banks. |
| M8 | **Report cards (official + PDF)** | PARTIAL | Grades + student sheet exist; no official term report artifact / PDF export. |
| M9 | **Push notifications** | MISSING | No FCM/APNs (or similar); no notification preferences. Targets: due homework, grades, absence, messages, announcements. |

---

## P3 - Low priority

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| L1 | **Student health / medical records** | MISSING | Allergies, nurse visits. |
| L2 | **Library / book loans** | MISSING | Catalog + checkout. |
| L3 | **Behavior / discipline notes** | MISSING | Incidents, praise, parent visibility. |

---

## Planned approach notes

### M7 - Quizzes / grading (optional)

- **Default = today’s behavior.** `gradingMode` defaults to `NONE` so existing HOMEWORK/TEST stay ungraded done/file homework.
- **Phase B (shipped):** `MANUAL` mode - student optional `submissionText` + files; teacher/admin `PATCH …/grade` with score/feedback.
- **Phase A (shipped):** `AUTO` quiz - MC + TRUE_FALSE questions; teacher CRUD; student submit auto-grades; correct answers revealed only when retries are exhausted (not after every attempt).
- **Gradebook:** still separate - no auto `GradeEntry` sync yet.
- **Not required:** question banks, proctoring, forced grading on every assignment.

## Suggested build order (next)

1. **M1** - privacy controls (consent, subject export/delete) on top of T5
2. **M5 / M6 / M9** - calendar events, leave, push
3. **M4 / M7 / M8** - channels, quizzes (remaining), report cards
4. **L\*** - low-priority modules
5. **T2** - admin attachments for lessons/steps + preview

---

## Recently closed

- **2026-10-27 - X1 List pagination (mobile homework):** Homework list/calendar incremental paging + server `q`; grades/messages conversation `q`; attendance/messages/grades search wired; attachments always API-paged.
- **2026-10-02 - T4 CSV + T5 Audit:** Admin CSV export/import for users, enrollments, grades; `AuditLog` + `/audit` page; write/CSV actions logged school-scoped.
- **2026-10-02 - A2 Messaging moderation:** Admin `/messages` overview; `Message.hiddenAt`/`hiddenById`; `GET /messages/moderation`, `PATCH …/:id/visibility`, `DELETE …/:id`; shared EN/FR/AR blocklist on send; participants no longer see hidden messages.
- **2026-10-02 - M7 Phase A Auto quizzes:** MC + TRUE_FALSE questions; `POST …/quiz/submit` auto-score; mobile teacher authoring + student take; student home opens assignment tiles.
- **2026-10-02 - M7 Phase B Manual grading:** Optional `gradingMode`/`maxScore`; completion score/feedback/submissionText; `PATCH /assignments/:id/grade`; admin + mobile teacher/student UX.
- **2026-10-01 - M2 Multi-school / branches:** `Organization` + `School` as campus; `ORG_ADMIN` role; `GET/POST /schools`, `POST /schools/active`; admin Branches page + sidebar switcher; seed Downtown + North.
- **2026-10-01 - A3 Comments moderation:** Admin moderation page; `hiddenAt`/`hiddenById`; school-wide list; EN/FR/AR blocked words on create/edit; hide/unhide/delete.
- **2026-10-01 - T6 Logo upload:** multipart `POST /schools/mine/logo`, public serve at `/api/v1/public/logos/:file`, BrandingPage upload/clear (URL field kept as optional).
- **2026-10-01 - T3 Announcements edit:** API `GET/PATCH /announcements/:id` + admin edit page.
- **2026-10-01 - T1 Homework admin depth:** `/homework/:id` with expected minutes, steps CRUD, per-student status + toggle; create/list support minutes.
- **2026-10-01 - A1 Curriculum admin:** `/courses/:id/curriculum` create/edit chapters and lessons (API already existed; no delete endpoints yet).
- **2026-10-01 - A4 / M3 Take attendance:** Admin take page + teacher mobile take-roll (API upsert already existed).

Removed from the open list after 2026-10-01 verification (were on an older “missing” list but already shipped):

- Users edit / deactivate / detail
- Classes edit, unenroll, roster, student progress
- Grades edit / delete
- Broad entity delete + bulk-delete (except chapter/lesson)
- Mobile homework steps / minutes / per-student status
- Mobile attachments for lessons/steps/submissions + preview
- Messaging admin moderation (hide / delete / blocklist)