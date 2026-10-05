# eSchool design system

> **Living document.** Update this when palette, spacing, list patterns, or branding rules change. Mobile (`apps/mobile`) and admin (`apps/admin`) both implement these tokens and patterns.
>
> Product gaps are tracked in [`GAPS.md`](GAPS.md); ship notes go in [`CHANGELOG.md`](../CHANGELOG.md).

Applies to **Flutter mobile** and **React admin web**. Product branding (school name, logo, primary/secondary hex) is **per campus branch** (`School`); the shell stays cool-neutral so brand color reads as an **accent**, not a full theme wash. Logos can be **uploaded** (stored under `uploads/logos`, served at `/api/v1/public/logos/:file`) or set via external URL. Organization admins switch the active branch in the admin sidebar; branding CSS vars refresh to the selected campus.

---

## 0. Direction

**Audience:** teachers, parents, students, and school admins doing daily schoolwork — not browsing a marketing site.

**Job:** make the next action obvious (sign in, mark homework done, take attendance, find a class) with as little visual noise as possible.

**Look:** calm classroom paper — cool gray surfaces, slate ink, a single teal brand accent. Modern through clarity and spacing, not decoration.

**Mobile experiment (branch `cursor/telegram-glass-mobile-5a89`):** Telegram-inspired floating frosted chrome — translucent inset header + bottom nav with blur; content scrolls underneath. School teal stays the selection accent. Content rows remain solid for readability. This is an opt-in experiment until reviewed.

Avoid (outside the glass experiment): purple SaaS defaults, warm cream + terracotta “AI brochure” looks, brand-color gradient washes, rainbow KPI kits, multi-layer shadows, glow effects, rounded-full pill stacks, ALL-CAPS chrome labels, tinted icon badges on every page title.

---

## 1. Principles

1. **Cool neutrals first** — page and chrome use cool gray surfaces, not warm cream/sand.
2. **Brand as accent** — school `primaryColor` tints CTAs, focus rings, nav selection, and subject bars. Never flood the whole chrome with brand fill or gradients.
3. **Breathe for ease** — density where lists need it; give page chrome and forms a little more air so the UI feels calm, not cramped.
4. **Flat headers** — same background as the page; no gradient app bars or heavy chrome.
5. **One job per section** — section label, then content. Avoid pill clusters and stat strips in list headers.
6. **Cards are rare** — use bordered modules for forms/filters/stats. Default lists are divider rows with an optional left accent bar.
7. **Quiet stats** — KPI numbers use ink + muted labels; at most one brand accent. No rainbow accent bars per tile.
8. **Light and dark** — same structure; dark uses cool charcoal surfaces.

---

## 2. Color tokens

Hex values are the source of truth. CSS custom properties (admin) and `AppColors` (Flutter) must stay aligned.

### Brand (per school; defaults)

| Token | Hex | Role |
|-------|-----|------|
| `--brand-primary` / `ocean` | `#1A6B7A` | Primary actions, focus, selected nav |
| `--brand-primary-deep` / `oceanDeep` | `#0F4C59` | Pressed / deep accent |
| `--brand-secondary` / `coral` | `#E07A5F` | Secondary accent (sparingly) |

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
| Section label | ~12 / 0.75rem | 600 | muted — **sentence case**, no tracking shout |

Struck-through + muted for completed student homework titles.

---

## 5. Radius, borders, elevation

- **Radius:** 10px modules/buttons/inputs; 8px small images/avatars; 2px accent bar.
- **Borders:** 1px `--line` (or `--card-border` = same). No thick frames.
- **Elevation:** prefer border over shadow. Login and modals may use a single soft shadow at low opacity — never stacked glows.

---

## 6. Components

### List rows (default)

- Full-bleed rows on page background.
- Optional **3px left accent** (subject / class color).
- Hairline divider under each row (indent past accent bar when present).
- Trailing chevron optional for navigation.

### Soft modules / cards

- Use for **forms, filters, KPI tiles** — not for every list item.
- White/dark card bg + 1px line + 10px radius.
- KPI tiles: no per-tile rainbow accent; optional shared quiet border only.

### Section headers

- Small muted label; optional `Title · count`.
- No large icon badges in default lists or page titles.

### Buttons

- Primary: fill `--brand-primary`, white label, 10px radius, weight 600.
- Secondary / quiet: text or outline using `--line` + ink.
- Destructive: clear red for errors (not brand coral).

### Inputs

- Filled surface, 10px radius, 1px `--line`.
- Focus: 2px brand primary (or outline mix).
- Comfortable padding (not cramped).

### Navigation

- **Mobile:** bottom bar on surface color; selected icon/label = brand primary; indicator tint ≈ primary @ 14% (light) / 22% (dark). Flat home header (no brand gradient).
- **Admin:** sidebar on `--surface`. Active item: soft brand tint + primary text + optional 3px leading accent. Group links under quiet sentence-case labels. Brand color may appear as a thin logo chip only — never a filled sidebar.

### Empty states

- Quiet centered icon + muted sentence. No card chrome.

### Media

- Images/videos open in-app; video loads only when the viewer opens.
- PDFs stay download / external.

---

## 7. Layout patterns

| Surface | Pattern |
|---------|---------|
| Login | Flat page bg; school name as the lead; quiet form module — no brand gradient wash |
| Homework day list | Course name (regular weight) on top · due · expected time; title below |
| Course detail | Link to full course homework (search + status + date filters) |
| Assignment (student) | Hide empty Steps / Attachments sections |
| Assignment (editor) | Always show Steps / Attachments so content can be added |
| Admin pages | Page title (text only) → optional form card → divider table or dense list |
| Admin dashboard | Quiet number tiles → chart modules; no rainbow KPI kit |

---

## 8. Implementation map

| Concern | Mobile | Admin |
|---------|--------|-------|
| Tokens | `apps/mobile/lib/theme.dart` (`AppColors`, `AppSpace`) | `apps/admin/src/index.css` (`:root` / `.dark`) |
| Branding | `locale_branding.dart` + API school | `branding.tsx` → `--brand-primary/secondary` |
| Theme mode | `ThemeController` | `theme.tsx` (`eschool_theme` key) |
| List row | `DenseListRow` | `.es-row` / table `.es-tr` |
| Module | `SoftCard` | `.es-card` |
| Section | `SectionHeader` | `.es-section` |
| Button | `FilledButton` | `.es-btn` |
| Input | `InputDecorationTheme` | `.es-input` |

When changing a token here, update **both** clients in the same change when practical.

---

## 9. Checklist for new UI

- [ ] Uses cool page bg and ink/muted from tokens (not ad-hoc slate/warm hex)
- [ ] Brand color only on accent / CTA / selection — never full-screen gradient
- [ ] Lists are divider rows unless the block is a form/filter/KPI
- [ ] Left accent bar when subject/class identity matters
- [ ] Section labels are small muted sentence-case text
- [ ] KPI / stat tiles stay monochrome (ink + muted)
- [ ] Works in light and dark
- [ ] Empty optional sections hidden for read-only users
