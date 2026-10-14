# eSchool design system

> **Living document.** Update this when palette, spacing, list patterns, or branding rules change. Mobile (`apps/mobile`) and admin (`apps/admin`) both implement these tokens and patterns.
>
> Product gaps are tracked in [`GAPS.md`](GAPS.md); ship notes go in [`CHANGELOG.md`](../CHANGELOG.md).

Applies to **Flutter mobile** and **React admin web**. Product branding (school name, logo, primary/secondary hex) is **per campus branch** (`School`); the shell stays cool-neutral so brand color reads as an **accent**, not a full theme wash. Logos can be **uploaded** (stored under `uploads/logos`, served at `/api/v1/public/logos/:file`) or set via external URL. Organization admins switch the active branch in the admin sidebar; branding CSS vars refresh to the selected campus.

---

## 0. Direction

**Audience:** teachers, parents, students, and school admins doing daily schoolwork - not browsing a marketing site.

**Job:** make the next action obvious (sign in, mark homework done, take attendance, find a class) with as little visual noise as possible.

**Look:** calm classroom paper on admin; on mobile, Telegram-inspired floating frosted **bottom nav** over a **solid** cool gray/white page, with a **flat in-page top bar**. School teal stays the selection / CTA accent. Content rows remain solid for readability.

Avoid: purple SaaS defaults, warm cream + terracotta “AI brochure” looks, brand-color gradient washes, rainbow KPI kits, multi-layer shadows, neon glow, ALL-CAPS chrome labels, tinted icon badges on every page title. Frosted glass is reserved for mobile shell chrome (header, nav, search FAB) - not for every list row.

---

## 1. Principles

1. **Cool neutrals first** - page and chrome use cool gray surfaces, not warm cream/sand.
2. **Brand as accent** - school `primaryColor` tints CTAs, focus rings, nav selection, and subject bars. Never flood the whole chrome with brand fill or gradients.
3. **Breathe for ease** - density where lists need it; give page chrome and forms a little more air so the UI feels calm, not cramped.
4. **Floating glass chrome (mobile)** - frosted **bottom nav** capsule with tight insets; **flat top bar** (school name + greeting + ⋮ prefs) is part of the page, not a floating capsule. Content clears the nav via `floatingListPadding`.
5. **One job per section** - section label, then content. Avoid pill clusters and stat strips in list headers.
6. **Cards are rare** - use bordered modules for forms/filters/stats. Default lists are divider rows with an optional left accent bar. **Exception (mobile Home):** each Home module is one `HomeSectionCard` (title + chevron → full screen, SoftCard body).
7. **Quiet stats** - KPI numbers use ink + muted labels; at most one brand accent. No rainbow accent bars per tile.
8. **Light and dark** - same structure; dark uses cool charcoal surfaces.
9. **Search is a FAB** - glass **circle docked to the right of the floating nav** (same row); tap expands a full-width search field above the chrome. No persistent top search bar on tab lists.
10. **Circular action FABs only** - compose / add / take-roll are brand-filled circles (no extended pill FABs). Stack primary above secondary with a small gap.
11. **Pull-to-refresh always** - every list/tab body uses `RefreshIndicator` + `AlwaysScrollableScrollPhysics`, including loading and empty states.
12. **Shell tabs** - Home · Courses · Messages · **More** (profile avatar). Homework and Timetable open from Home section headers (title + chevron) or the More list - not bottom tabs.
13. **More tab** - profile (photo / initial), Set photo · Settings · Sign out cards, then Announcements / Grades / Attendance (/ My classes), then Homework / Timetable.

---

## 2. Color tokens

Hex values are the source of truth. CSS custom properties (admin) and `AppColors` (Flutter) must stay aligned.

### Brand (per school; defaults)

| Token | Hex | Role |
|-------|-----|------|
| `--brand-primary` / `ocean` | `#CCEABC` | Primary actions, focus, selected nav |
| `--brand-primary-deep` / `oceanDeep` | `#5F8F45` | Pressed / deep accent (text on light) |
| `--brand-secondary` / `coral` | `#FDCC9D` | Secondary accent (sparingly) |

### Semantic / subject accents

| Token | Hex | Use |
|-------|-----|-----|
| `leaf` | `#3D8B6E` | Success / done |
| `sun` | `#C47A2C` | Warning / attention |
| `dusk` | `#5B6EA8` | Alternate subject tint |

Subject/course color: hash subject name into `{ ocean, leaf, coral, dusk, sun }`. Use on **list accent bars only**, not on every icon and KPI.

### Light surfaces

| Token | Hex | CSS |
|-------|-----|-----|
| Page / scaffold | `#F3F5F7` | `--page-bg` |
| Elevated / nav surface | `#FFFFFF` | `--surface` |
| Card / module | `#FFFFFF` | `--card-bg` |
| Soft fill (chips, sky) | `#E6ECF0` | `--soft-bg` |
| Ink | `#152028` | `--page-fg` |
| Muted | `#5A6A72` | `--muted` |
| Hairline | `#DDE2E6` | `--line` |

### Dark surfaces

| Token | Hex | CSS |
|-------|-----|-----|
| Page | `#0F1417` | `--page-bg` |
| Nav / elevated | `#151A1E` | `--surface` |
| Card | `#1A2126` | `--card-bg` |
| Soft fill | `#243038` | `--soft-bg` |
| Ink | `#E8EEF1` | `--page-fg` |
| Muted | `#9AADB8` | `--muted` |
| Hairline | `#2A3238` | `--line` |

On dark, lift brand primary ~18% toward white so accents stay visible.

---

## 3. Spacing

Readable scale (logical px):

| Token | Value | Use |
|-------|-------|-----|
| `xs` | 2 | Tight gaps |
| `sm` | 4 | Inline icon gap |
| `md` | 8 | Section label padding |
| `page` | 16 | Page horizontal inset / row horizontal |
| `rowV` | 12 | List row vertical padding |
| `section` | 20 | Between major blocks |
| `lg` | 28 | Empty-state / form padding |
| `accentBar` | 3 | Left subject / status bar width |

Admin maps these to rem via CSS vars `--space-*`.

---

## 4. Typography

- **Admin:** IBM Plex Sans (clear institutional UI sans).
- **Mobile:** system / Material sans with matching size scale (no decorative display fonts).
- Hierarchy:

| Role | Size | Weight | Color |
|------|------|--------|-------|
| Page title | ~22 / 1.375rem | 650 | ink |
| App / panel title | ~16 / 1rem | 650 | ink |
| Row title | ~14.5 / 0.9rem | 600 | ink |
| Body | ~14 / 0.875rem | 400 | ink |
| Meta / due | ~12.5 / 0.75rem | 400 | muted |
| Section label | ~12 / 0.75rem | 600 | muted - **sentence case**, no tracking shout |

Struck-through + muted for completed student homework titles.

---

## 5. Radius, borders, elevation

- **Radius:** 10px modules/buttons/inputs; 8px small images/avatars; 2px accent bar.
- **Borders:** 1px `--line` (or `--card-border` = same). No thick frames.
- **Elevation:** prefer border over shadow. Login and modals may use a single soft shadow at low opacity - never stacked glows.

---

## 6. Components

### List rows (default)

- Full-bleed rows on page background.
- Optional **3px left accent** (subject / class color).
- Hairline divider under each row (indent past accent bar when present).
- Trailing chevron optional for navigation.

### Soft modules / cards

- Use for **forms, filters, KPI tiles** - not for every list item.
- White/dark card bg + 1px line + 10px radius.
- KPI tiles: no per-tile rainbow accent; optional shared quiet border only.
- **Mobile Home:** borderless ~20px SoftCards (`HomeSectionCard`); swipeable Due Tomorrow / This Week (Homework + Tests); Tomorrow's Schedule list with subject accent bars.

### Section headers

- Default lists: small muted label; optional `Title · count`. No large icon badges.
- **Mobile Home:** bold ink title + chevron (`›`) - the whole header opens that section’s screen. Optional muted subtitle / count. Skip overflow `⋮` unless the section has real actions.

### Buttons

- Primary: fill `--brand-primary`, ink label (`--btn-fg`; white on dark primaries), 10px radius, weight 600.
- Secondary / quiet: text or outline using `--line` + ink.
- Destructive: clear red for errors (not brand coral).

### Inputs

- Filled surface, 10px radius, 1px `--line`.
- Focus: 2px brand primary (or outline mix).
- Comfortable padding (not cramped).

### Navigation

- **Mobile shell:** Transparent `SchoolHomeHeader` (in-flow, no surface/divider) + compact frosted **bottom nav pill (~48px)** over a **solid** page background (`FloatingGlassNav`). Tabs: Home · Courses · Messages · More (avatar).
- **Mobile header prefs:** ⋮ overflow (`HeaderPrefsMenu`) for language + theme (SharedPreferences).
- **Mobile FABs:** Always **circles**. Primary actions (compose) stack **above** the search circle; search sits **above** the nav (bottom-right, small gap).
- **Mobile search:** `FloatingSearchLayer` positions the search circle above the floating nav; expands to a frosted field above the chrome.
- **More tab:** `MoreScreen` - profile, action cards, drawer destinations as a list.
- **Admin:** sidebar on `--surface`. Active item: soft brand tint + primary text + optional 3px leading accent. Group links under quiet sentence-case labels. Brand color may appear as a thin logo chip only - never a filled sidebar. Below 1024px the sidebar becomes an off-canvas drawer behind a compact top bar (menu + school name + lang/theme); from 1024px up it is persistent, with padding and sidebar width scaling through 1080p / 2K / 4K.

### Empty states

- Quiet centered icon + muted sentence.
- Inside Home section cards: `EmptyHint(compact: true)` - icon ~22px, tight padding (not a tall hero, not a one-liner).

### Media

- Images/videos open in-app; video loads only when the viewer opens.
- PDFs stay download / external.

---

## 7. Layout patterns

| Surface | Pattern |
|---------|---------|
| Login | Cool paper texture on page bg; school logo + name lead the viewport (page-level from ~1024px, in-card on phone); quiet form module - no brand gradient wash |
| Homework day list | Course name (regular weight) on top · due · expected time; title below |
| Course detail | Link to full course homework (search + status + date filters) |
| Assignment (student) | Hide empty Steps / Attachments sections |
| Assignment (editor) | Always show Steps / Attachments so content can be added |
| Admin pages | Page title (text only) → optional form card → divider table or dense list |
| Admin list page | Header (title + primary/⋮) → optional quiet meta → `ListToolbar` (search + filters + pager) → bulk bar → `PhoneList` / `.es-table-wrap`. No free-floating filter rows. |
| Admin feedback | Transient toasts (`toast.error` / `success` / `info`) - not sticky error/notice paragraphs under page headers |
| Role badges | Sentence-case labels (“Org admin”, “Student”); tinted chips; enum codes stay in API/CSV only |
| Admin dashboard | Today attention list (exceptions → deep links) first; quiet glance KPIs; charts secondary; no rainbow KPI kit |

---

## 8. Implementation map

| Concern | Mobile | Admin |
|---------|--------|-------|
| Tokens | `apps/mobile/lib/theme.dart` (`AppColors`, `AppSpace`) | `apps/admin/src/index.css` (`:root` / `.dark`) |
| Glass chrome | `apps/mobile/lib/widgets/glass.dart` | - |
| Floating search | `FloatingSearchLayer` in `list_search_bar.dart` | - |
| Branding | `locale_branding.dart` + API school | `branding.tsx` → `--brand-primary/secondary` |
| Theme mode | `ThemeController` | `theme.tsx` (`eschool_theme` key) |
| List row | `DenseListRow` | `.es-row` / table `.es-tr` |
| Module | `SoftCard` | `.es-card` |
| Section | `SectionHeader` | `.es-section` |
| Home section | `HomeSectionCard` | - (mobile) |
| Button | `FilledButton` | `.es-btn` |
| Input | `InputDecorationTheme` | `.es-input` |

When changing a token here, update **both** clients in the same change when practical.

---

## 9. Checklist for new UI

- [ ] Uses cool page bg and ink/muted from tokens (not ad-hoc slate/warm hex)
- [ ] Brand color only on accent / CTA / selection - never full-screen gradient
- [ ] Lists are divider rows unless the block is a form/filter/KPI
- [ ] Left accent bar when subject/class identity matters
- [ ] Section labels are small muted sentence-case text
- [ ] KPI / stat tiles stay monochrome (ink + muted)
- [ ] Works in light and dark
- [ ] Empty optional sections hidden for read-only users
- [ ] Mobile list screens: floating search FAB (not a top search bar); pull-to-refresh always works
- [ ] Floating chrome never covers list rows / FABs (`floatingListPadding` / `floatingFabInset`)
- [ ] Action FABs are circles (no `.extended`); glass nav ~48px with search circle **above** it
