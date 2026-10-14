# eSchool Mobile UI Redesign - Design Brief

> **Status:** **Approved & implemented** (updated 2026-10-06). Locked decisions below are reflected in `apps/mobile`.  
> **Scope:** `apps/mobile` student/parent shell, teacher shell, and shared theme primitives.  
> **Date:** 2026-09-22 (glass shell + floating search: 2026-10-06)

---

## Locked decisions (approved)

| # | Decision | Implementation |
| --- | --- | --- |
| 1 | **Divider lists** (not heavy SoftCards) as default for assignments, courses, messages, etc. | `DenseListRow` + hairline `Divider`; SoftCard only for forms / settings / rare modules |
| 2 | Subject color as a **left accent bar** (not big color icon badges) | 3px bar via `DenseListRow.accent` / SoftCard accent |
| 3 | **Telegram-style floating bottom nav** + **transparent top header** (no bar/divider); tight insets | `FloatingGlassNav` + `SchoolHomeHeader` + ⋮ `HeaderPrefsMenu` |
| 4 | **No** Home 2×2 stat cards - denser Home focused on due work + tomorrow’s schedule | Swipeable Due Tomorrow / This Week card; schedule list below |
| 5 | **Cool** neutral gray/white surfaces; school `primaryColor` for selected nav / CTAs only | Solid page bg (no gradient wash); monochrome nav icons; primary for selection |
| 6 | **Search circle above nav** (bottom-right, small gap) | `FloatingSearchLayer` + `floatingListPadding(hasSearchFab: …)` |
| 7 | **Pull-to-refresh always** - including empty / loading | `RefreshIndicator` + `AlwaysScrollableScrollPhysics` |
| 8 | **Floating chrome never covers content** | `floatingListPadding` / `floatingFabInset` / `floatingNavClearance` |
| 9 | **Circular FABs only** - compose / add / take-roll (no extended pills) | `FloatingActionButton` + `CircleBorder` theme; tooltips for labels |
| 10 | **Nav = Home · Courses · Messages · More** | Homework + Timetable via Home title+chevron / More list |
| 11 | **Home = carded sections** | `HomeSectionCard`: bold title + › → full screen; SoftCard body; compact empty |
| 11 | **More tab** replaces hamburger | Profile + Set photo / Settings / Sign out + destination list |

---

## 1. Executive summary

The previous Flutter UI was readable and branded, but read as **generic “soft edtech”**: every row was a shadowed `SoftCard`, icons sat in large tinted badges, section headers repeated tab titles with 40px icons, and page padding left little content above the fold.

The shipped system is **density-first lists** under **Telegram-inspired floating frosted chrome**: quiet content rows, subject accent bars, brand primary used sparingly (nav selection + CTAs), and a collapsible search circle stacked **above** the glass nav.

---

## 2. What was overdone (pre-redesign audit)

Skimmed: `theme.dart`, `student_home.dart`, `dashboard_screen.dart`, `homework_list_screen.dart`, `courses_screen.dart`, `schedule_screen.dart`, `messages_list_screen.dart` / `chat_screen.dart`, drawer, and drawer destinations (grades / attendance / announcements).

| Pattern | Former default | Why it felt “AI / generic” |
| --- | --- | --- |
| **List container** | Almost every row is `SoftCard` (radius **18**, border + soft shadow, padding **16**) | Cards on cards; content looks padded for a marketing site, not a daily tool |
| **Leading icons** | `ColorIcon` default **48**, commonly **40–44** on rows | Icon badge competes with title |
| **Section headers** | `SectionHeader` + colored 40px icon on every tab | Redundant with bottom nav / AppBar |
| **Page gutters** | `EdgeInsets.all(20)` / `fromLTRB(20, …)` everywhere | Few items visible before scroll |
| **Home header** | Full-width gradient + shadow + logo + greeting + menu | Heavy chrome shared above all tabs |
| **Bottom nav** | `NavigationBar` height **64**; each tab a different accent via `colorfulDest` | Rainbow destinations |
| **Dashboard stats** | 2×2 grid of SoftCards | Stat-card dashboard cliché |
| **Empty states** | SoftCard + 44px ColorIcon | Empty as another hero card |
| **Drawer** | Every item led by 40px ColorIcon | Menu should be compact |
| **Palette** | Cream/sand + coral/leaf/dusk on many chrome pieces | Warm “soft school” look |
| **Search** | Persistent top search bar on every list | Steals fold space; competes with chrome |

**Kept:**

- School branding (`brandingController` primary / logo / school name).
- User-controlled **font scale** (`FontSizeController`).
- Subject hash colors as **3px bars**.
- IA: Home / Homework / Courses / Timetable / Messages + drawer.
- Checkbox completion on assignments.

---

## 3. Inspiration sources (what we borrowed)

### Messaging / mobile shells

| Product | Borrow |
| --- | --- |
| **Telegram** | Floating frosted bottom tab capsule; **tight edge padding**; search circle **above** nav; compose FAB stacked above search; content scrolls behind |
| **iOS Messages / WhatsApp** | Dense conversation rows; unread as a quiet accent |

### School / parent apps

| Product | Borrow |
| --- | --- |
| **PowerSchool Mobile** | Compact overview; schedule as time-forward list |
| **Google Classroom** | Assignment rows; class identity via color bar |
| **Remind / ClassDojo** | Plain conversation list; simple bottom nav |

### Task / productivity apps

| Product | Borrow |
| --- | --- |
| **Things 3 / Todoist** | Hairline separators; small check circles; subject as accent |
| **Linear / Notion mobile** | Dense rows; minimized chrome |

---

## 4. Before → after (shipped)

| Before | After |
| --- | --- |
| SoftCard is the default row | **`DenseListRow`** default; SoftCard rare |
| 20px page padding, 10–12px between cards | **12** horizontal inset; **0** + divider |
| 40–48px tinted icon badges | Outline icons ≤22; subject **3px bar** |
| SectionHeader with big ColorIcon | Plain muted overline (`SectionHeader`) |
| Rainbow nav / card tints | Neutral surfaces; primary for selected nav + CTAs |
| Gradient / flat solid header | **Transparent in-flow header** (logo + names + ⋮ on page backdrop) |
| Material `NavigationBar` docked | **Floating frosted bottom nav capsule** (tight inset) |
| Top `ListSearchBar` always visible | **Search circle above nav** → expands field above chrome |
| Extended / pill FABs | **Circular** brand-filled FABs + tooltip |
| Empty = SoftCard + big icon | Centered muted text + icon ≤28 |
| 4 colorful stat cards | Removed; tomorrow / week / tests lists |
| Short lists can’t pull-to-refresh | **AlwaysScrollable** + refresh on loading/empty |

---

## 5. Explicit avoid list

Do **not** ship (or reintroduce):

1. Huge leading icons (tinted rounded squares ≥36 on dense lists).
2. SoftCard-per-row with shadow + thick border + 16px padding.
3. Purple / indigo gradient themes, neon glow, or glassmorphism on **every** row/card.
4. Rainbow bottom nav (each destination a different accent color).
5. Duplicate headers (gradient school header + SectionHeader icon + list chrome).
6. Stat-card dashboards as the main Home content.
7. Pill clusters, floating badges on headers, emoji-as-UI.
8. Everything tinted with school primary.
9. Warm cream + terracotta as the only identity.
10. Oversized touch targets that waste space on secondary actions.
11. Persistent top search bars on tab list screens (use the floating search FAB).
12. Floating nav / FABs that cover the last list rows (always pad with clearance helpers).
13. Extended / pill-shaped FABs for primary actions - use **circles** + tooltip.

---

## 6. Design system (implemented)

### 6.1 Spacing (`AppSpace`)

| Token | Value | Use |
| --- | --- | --- |
| `xs` | 2 | Micro gaps |
| `sm` | 4 | Dense row gaps |
| `md` | 8 | Related controls |
| `page` | 12 | Horizontal page inset |
| `section` | 16 | Section breaks |
| `lg` | 24 | Major separation |
| `accentBar` | 3 | Subject / identity bar |
| `rowV` | 10 | List row vertical padding |

Glass: `AppGlass.inset` **8**, nav height **48**, item width **72**, icon↔label gap **5**, action circle **48**, FAB stack gap **6**, blur σ **24**, soft shadow. Solid cool page bg (no decorative gradient). Selected tab is a concentric stadium pill.

### 6.2 Type (denser Medium baseline)

| Role | Medium |
| --- | --- |
| Screen / section overline | 11–12 / w600 muted |
| Row title | 14–14.5 / w600 |
| Body | 13–13.5 |
| Meta | 12 muted |
| Nav label | 10.5–11; selected = primary |

### 6.3 Color

- Content surfaces: cool gray/white (dark: cool charcoal).
- Glass fill: white ~62% / dark card ~58% + blur.
- Brand primary: selected nav, filled **circular** FABs, unread dots, links, active search icon.
- Subject colors: left accent bar only on relevant rows.
- Coral / leaf: overdue / done semantics only.

### 6.4 Components

- **`DenseListRow`** - default list primitive.
- **`SoftCard`** - radius 12, border only, no shadow; forms / settings / Home section bodies.
- **`HomeSectionCard`** - bold title + chevron → full screen; SoftCard body (student/teacher Home).
- **`GlassSurface` / `FloatingSchoolHeader` / `FloatingGlassNav`** - shell chrome.
- **`FloatingSearchLayer`** - search circle sits **above** the nav pill (bottom-right); compose stacks above the circle.
- **`ColorIcon`** - default size 28; rare callouts.
- **`EmptyHint`** - quiet centered empty; `compact: true` inside Home cards.
- **`InitialsAvatar`** - 36px for people lists.
- **`DrawerPrefsBar`** - language + theme icons next to sign out.
- Clearance helpers: `floatingHeaderClearance`, `floatingNavClearance`, `floatingListPadding`, `floatingFabInset`.

---

## 7. Screen map (shipped)

| Screen | Notes |
| --- | --- |
| Shell (student / teacher) | Flat header + floating bottom nav; tabs Home · Courses · Messages · More |
| Home | Two equal half-height cards (assignments + schedule); page not scrollable - scroll inside each card; swipe Due Tomorrow ↔ This Week with fade/scale |
| More | Profile photo/initial, Set photo · Settings · Sign out, then list destinations |
| Homework / Timetable | Pushed screens (not bottom tabs) |
| Courses | Accent-bar rows; floating search |
| Messages | Avatar + divider list; circular compose FAB stacked above search circle |
| Grades / Attendance / Announcements | Floating search; always pull-to-refresh |
| Teacher classes | Same list language; SoftCard only for quick actions |
| Login / Settings | SoftCard retained for form modules |

---

## 8. Implementation checklist

1. ~~Tokens~~ - `theme.dart` spacing, type, cool surfaces, SoftCard/ColorIcon.
2. ~~List primitives~~ - `DenseListRow` across shells.
3. ~~Glass chrome~~ - floating header + nav; **tight insets**; clearance padding.
4. ~~Floating search~~ - `FloatingSearchLayer` on list screens.
5. ~~Circular FABs~~ - no extended pills; theme `CircleBorder`.
6. ~~Pull-to-refresh~~ - always-scrollable lists including loading/empty.
7. ~~Home~~ - stats removed; denser **carded** sections (title + chevron).
8. ~~Polish~~ - empties, homework chips, dark mode coherent.

---

## 9. Success criteria

- Home shows greeting + **≥4–5** tomorrow items without scrolling past the fold (vs ~1–2 SoftCards).
- Homework shows **≥6–7** assignments per viewport at Medium font.
- Brand primary mainly on **nav selection + CTAs**.
- Feels closer to **Telegram chrome + Classroom / Todoist lists** than a Soft UI kit.
- Last list rows and FABs are never hidden under the glass nav or search control.
- Pull-to-refresh works on every tab even when the list is short or empty.

---

## 10. Decisions (resolved)

1. **Row chrome:** Divider list - **done**.
2. **Subject color:** Left accent bar - **done**.
3. **Home header / nav:** Flat header + floating bottom nav; More tab - **done**.
4. **Dashboard stats:** Removed entirely - **done**.
5. **Surfaces:** Cool gray/white + school primary accent - **done**.
6. **Search placement:** Circle above nav (bottom-right) - **done**.
7. **Refresh:** Always available on list bodies - **done**.
8. **FAB shape:** Circles only (Telegram-like) - **done**.
9. **Chrome density:** Tight floating insets - **done**.
10. **Homework / Timetable:** Off navbar; Home title+chevron + More - **done**.
11. **Home carded sections:** `HomeSectionCard` + compact empties - **done**.

---

*Implemented in `apps/mobile`. Hot-restart the Flutter app to pick up theme/token changes.*
