# Changelog

All notable changes to eSchool are documented here.

Format: newest first. When closing an item from [`docs/GAPS.md`](docs/GAPS.md), add an entry here and update architecture/design docs if needed.

---

## Unreleased

### Docs

- Added living feature-gap plan [`docs/GAPS.md`](docs/GAPS.md) (verified 2026-10-01). Closed from the prior “missing” list after audit: users edit/deactivate, classes roster/unenroll/progress, grades edit/delete, bulk delete, mobile homework depth, mobile multi-target attachments + preview.
- Linked gaps + changelog from README and architecture docs.

---

## 2026-09 (session highlights)

Mobile and admin work from recent sessions (not exhaustive; see git history for full detail):

- Mobile homework calendar: filter sheet (day/week/month + unfinished-only for students).
- Mobile teacher timetable: own sessions vs section; calendar day default with optional week; denser week grid overflow fix.
- Admin schedule: teacher filter.
- Offline mobile list cache via SharedPreferences (avoids path_provider plugin gap).
- Teacher mobile drawer: Timetable vs My classes.
