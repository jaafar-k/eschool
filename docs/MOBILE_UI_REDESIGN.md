# eSchool Mobile UI Redesign — Design Brief

> **Status:** **Approved & implemented** (2026-09-22). Locked decisions below are reflected in `apps/mobile`.  
> **Scope:** `apps/mobile` student/parent shell, teacher shell, and shared theme primitives.  
> **Date:** 2026-09-22

---

## Locked decisions (approved)

| # | Decision | Implementation |
| --- | --- | --- |
| 1 | **Divider lists** (not heavy SoftCards) as default for assignments, courses, messages, etc. | `DenseListRow` + hairline `Divider`; SoftCard only for forms / settings / rare modules |
| 2 | Subject color as a **left accent bar** (not big color icon badges) | 3px bar via `DenseListRow.accent` / SoftCard accent |
| 3 | **Header** shares the same background as the body (WhatsApp-like flat — no gradient chrome) | `SchoolHomeHeader` uses scaffold bg + ink text + bottom divider |
| 4 | **No** Home 2×2 stat cards — denser Home focused on tomorrow / upcoming | Stats removed; tomorrow + this week + upcoming tests as dense rows |
| 5 | **Cool** neutral gray/white surfaces; school `primaryColor` for selected nav / CTAs only | Scaffold `#F5F6F7`; drop warm sand/cream wash; monochrome bottom nav |

---

## 1. Executive summary

The previous Flutter UI was readable and branded, but read as **generic “soft edtech”**: every row was a shadowed `SoftCard`, icons sat in large tinted badges, section headers repeated tab titles with 40px icons, and page padding left little content above the fold.

The implemented system is **density-first**: quiet chrome, divider lists, subject accent bars, and brand primary used sparingly (nav selection + CTAs).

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

**Kept:**

- School branding (`brandingController` primary / logo / school name).
- User-controlled **font scale** (`FontSizeController`).
- Subject hash colors as **3px bars**.
- IA: Home / Homework / Courses / Timetable / Messages + drawer.
- Checkbox completion on assignments.

---

## 3. Inspiration sources (what we borrowed)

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
| Gradient header always on | Flat shared header (scaffold bg) |
| Empty = SoftCard + big icon | Centered muted text + icon ≤28 |
| 4 colorful stat cards | Removed; tomorrow / week / tests lists |

---

## 5. Explicit avoid list

Do **not** ship (or reintroduce):

1. Huge leading icons (tinted rounded squares ≥36 on dense lists).
2. SoftCard-per-row with shadow + thick border + 16px padding.
3. Purple / indigo gradient themes, glow shadows, or neon glassmorphism.
4. Rainbow bottom nav (each destination a different accent color).
5. Duplicate headers (gradient school header + SectionHeader icon + list chrome).
6. Stat-card dashboards as the main Home content.
7. Pill clusters, floating badges on headers, emoji-as-UI.
8. Everything tinted with school primary.
9. Warm cream + terracotta as the only identity.
10. Oversized touch targets that waste space on secondary actions.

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

### 6.2 Type (denser Medium baseline)

| Role | Medium |
| --- | --- |
| Screen / section overline | 11–12 / w600 muted |
| Row title | 14–14.5 / w600 |
| Body | 13–13.5 |
| Meta | 12 muted |
| Nav label | 11; selected = primary |

### 6.3 Color

- Scaffold light: `#F5F6F7`; dark: cool charcoal.
- Brand primary: selected nav, filled buttons, FAB, unread dots, links.
- Subject colors: left accent bar only on relevant rows.
- Coral / leaf: overdue / done semantics only.

### 6.4 Components

- **`DenseListRow`** — default list primitive.
- **`SoftCard`** — radius 12, border only, no shadow; forms / settings.
- **`ColorIcon`** — default size 28; rare callouts.
- **`SchoolHomeHeader`** — flat, body bg.
- **`navDest`** — monochrome; theme paints selection.
- **`EmptyHint`** — quiet centered empty.
- **`InitialsAvatar`** — 36px for people lists.

---

## 7. Screen map (shipped)

| Screen | Notes |
| --- | --- |
| Home | No stats; tomorrow + this week + tests |
| Homework | Filter chips + dense checkbox rows |
| Courses | Accent-bar rows; detail without SoftCard wraps |
| Timetable | Compact date pager; time column + accent bar |
| Messages | Avatar + divider list; chat bubbles tightened |
| Grades / Attendance / Announcements | Divider lists |
| Teacher classes | Same list language; SoftCard only for quick actions |
| Login / Settings | SoftCard retained for form modules |

---

## 8. Implementation checklist

1. ~~Tokens~~ — `theme.dart` spacing, type, cool surfaces, nav height 58, SoftCard/ColorIcon, flat header.
2. ~~List primitives~~ — `DenseListRow` across shells.
3. ~~Chrome~~ — flat header; dense drawer; monochrome nav.
4. ~~Home~~ — stats removed; denser sections.
5. ~~Polish~~ — empties, homework chips, dark mode coherent.

---

## 9. Success criteria

- Home shows greeting + **≥4–5** tomorrow items without scrolling past the fold (vs ~1–2 SoftCards).
- Homework shows **≥6–7** assignments per viewport at Medium font.
- Brand primary mainly on **nav selection + CTAs**.
- Feels closer to **Classroom / PowerSchool / Todoist** than a Soft UI kit.

---

## 10. Decisions (resolved)

1. **Row chrome:** Divider list — **done**.
2. **Subject color:** Left accent bar — **done**.
3. **Home header:** Flat shared bar (body bg), no gradient — **done**.
4. **Dashboard stats:** Removed entirely — **done**.
5. **Surfaces:** Cool gray/white + school primary accent — **done**.

---

*Implemented in `apps/mobile`. Hot-restart the Flutter app to pick up theme/token changes.*
