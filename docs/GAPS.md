# eSchool — open feature gaps

> **Living plan.** When adding a feature request, put it here. When shipping it, **remove or check it off here**, add an entry to [`CHANGELOG.md`](../CHANGELOG.md), and update [`ARCHITECTURE.md`](ARCHITECTURE.md) / [`DESIGN.md`](DESIGN.md) if models, APIs, or UI patterns changed.
>
> Last verified against the codebase: **2026-10-01**.

Status legend: **MISSING** · **PARTIAL** (API and/or one client exists; named client still thin) · ~~DONE~~ (removed from this file when closed)

---

## How to maintain this file

1. **Discover / request** → add under the right priority section with a one-line scope.
2. **Ship** → delete the item (or move a one-liner to CHANGELOG “Done previously” only if useful).
3. **Always with a ship:**
   - `CHANGELOG.md` — what changed for users/devs
   - `docs/ARCHITECTURE.md` — modules, models, endpoints, clients
   - `docs/DESIGN.md` — if visual/interaction patterns changed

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

---

## P0 — Admin major gaps

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| A1 | **Chapters / lessons admin UI** | MISSING | API + mobile edit exist; admin courses page shows chapter **count** only. Need create/edit curriculum tree in admin. |
| A2 | **Messaging admin overview / moderation** | MISSING | No admin routes; API is student/teacher only. Need school-wide overview, flag/hide/delete. |
| A3 | **Comments moderation UI** | MISSING | API has list/patch/delete; no admin moderation queue or filters. |
| A4 | **Take attendance (create session / mark roll)** | MISSING UI | `POST /attendance/sessions` exists; admin = list/delete only; mobile = history only. Need admin + teacher mobile take-roll. |

---

## P1 — Thin / incomplete existing pages

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| T1 | **Homework admin depth** | PARTIAL | Admin: create/list/inline edit/delete + assignment attachments. Still missing in **admin**: steps UI, expected minutes, completion overview, per-student status (mobile already has these). |
| T2 | **Attachments in admin** | PARTIAL | Admin uploads for homework only; no lesson/step/submission attach in admin; no in-app preview (download only). Mobile already covers multi-target + preview. |
| T3 | **Announcements edit** | PARTIAL | Create + list + delete/bulk. No edit UI; API has no `PATCH`. |
| T4 | **CSV import / export** | MISSING | Bulk delete exists; no CSV for users, enrollments, grades, etc. |
| T5 | **Audit / activity log** | MISSING | No model, API, or admin UI. |
| T6 | **Branding logo file upload** | MISSING | `logoUrl` text field only (`BrandingPage`); need multipart upload + stored asset. |

*Cross-cutting deletes:* most entities already support delete/deactivate. Remaining delete gaps fold into A1 (chapter/lesson) and A2 (messages).

---

## P2 — Medium priority product

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| M1 | **Audit logs & privacy controls** | MISSING | COPPA/GDPR-style consent, data export/delete subject rights. Builds on T5. |
| M2 | **Multi-school / district admin** | PARTIAL | Single-tenant `School` + branding; no branches, district role, or school switcher. |
| M3 | **Teacher live take-roll** | PARTIAL | Same as A4 for mobile teachers; API ready. |
| M4 | **Group messaging / class channels** | MISSING | Schema is 1:1 only (`participantAId` / `participantBId`). |
| M5 | **Calendar events** | PARTIAL | Timetable + holidays exist. Missing exams, PT meetings, school events on calendar. |
| M6 | **Leave / absence requests** | MISSING | Parent submit → teacher/admin approve. `EXCUSED` status exists on attendance only. |
| M7 | **Online quizzes / graded submissions** | MISSING | `AssignmentType.TEST` + file submission / done flag only; no questions, auto-score, or rubric. |
| M8 | **Report cards (official + PDF)** | PARTIAL | Grades + student sheet exist; no official term report artifact / PDF export. |
| M9 | **Push notifications** | MISSING | No FCM/APNs (or similar); no notification preferences. Targets: due homework, grades, absence, messages, announcements. |

---

## P3 — Low priority

| ID | Gap | Status | Notes / target |
|----|-----|--------|----------------|
| L1 | **Student health / medical records** | MISSING | Allergies, nurse visits. |
| L2 | **Library / book loans** | MISSING | Catalog + checkout. |
| L3 | **Behavior / discipline notes** | MISSING | Incidents, praise, parent visibility. |

---

## Suggested build order (when picking work)

1. **A4 / M3** — take attendance (unblocks daily ops; API ready)
2. **A1** — curriculum admin (chapters/lessons)
3. **T1** — deepen homework admin to match mobile/API
4. **T3** — announcement PATCH + edit
5. **T6** — logo upload (small, visible)
6. **A3 → A2** — moderation surfaces
7. **T4 / T5 / M1** — CSV + audit/privacy
8. **M5 / M6 / M9** — calendar events, leave, push
9. **M4 / M7 / M8** — channels, quizzes, report cards
10. **M2** then **L\*** — multi-school, then low-priority modules

---

## Recently closed (audit snapshot)

Removed from the open list after 2026-10-01 verification (were on an older “missing” list but already shipped):

- Users edit / deactivate / detail
- Classes edit, unenroll, roster, student progress
- Grades edit / delete
- Broad entity delete + bulk-delete (except chapter/lesson/messages)
- Mobile homework steps / minutes / per-student status
- Mobile attachments for lessons/steps/submissions + preview
