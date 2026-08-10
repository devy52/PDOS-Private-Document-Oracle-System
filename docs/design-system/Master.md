# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.\
> If that file exists, its rules **override** this Master file.\
> If not, strictly follow the rules below.

---

**Project:** PDOS (Private Discovery Oracle System)\
**Generated:** 2026-08-04 03:12:59\
**Category:** Enterprise Security Tool

---

## Global Rules

### Color Palette (Dark Mode)

RoleHexCSS VariablePrimary`#1A3A5F--color-primary`On Primary`#FFFFFF--color-on-primary`Secondary`#4F8FF7--color-secondary`Accent/CTA`#14B8A6--color-accent`Background`#0F1117--color-background`Surface`#1A1D27--color-surface`Surface Low`#242734--color-surface-low`Foreground`#E8EDF2--color-foreground`Muted`#9CA3AF--color-muted`Border`#2D3042--color-border`Destructive`#EF4444--color-destructive`Warning`#F59E0B--color-warning`Success`#10B981--color-success`Ring`#4F8FF7--color-ring`

**Color Notes:** Deep navy/dark grey enterprise palette. Teal accent for CTAs, muted indigo/blue for interactive elements.

### Typography

- **Heading Font:** Inter
- **Body Font:** Inter
- **Mood:** enterprise, security tool, professional, clean, dense data, legible at small sizes
- **Google Fonts:** [Inter](https://fonts.google.com/share?selection.family=Inter:wght@400;500;600;700;800&display=swap)

**CSS Import:**

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
```

### Spacing Variables

TokenValueUsage`--space-xs4px` / `0.25rem`Tight gaps`--space-sm8px` / `0.5rem`Icon gaps, inline spacing`--space-md16px` / `1rem`Standard padding`--space-lg24px` / `1.5rem`Section padding`--space-xl32px` / `2rem`Large gaps`--space-2xl48px` / `3rem`Section margins`--space-3xl64px` / `4rem`Hero padding

### Shadow Depths

LevelValueUsage`--shadow-sm0 1px 2px rgba(0,0,0,0.05)`Subtle lift`--shadow-md0 4px 6px rgba(0,0,0,0.1)`Cards, buttons`--shadow-lg0 10px 15px rgba(0,0,0,0.1)`Modals, dropdowns`--shadow-xl0 20px 25px rgba(0,0,0,0.15)`Hero images, featured cards

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #14B8A6;
  color: #0F1117;
  padding: 10px 20px;
  border-radius: 6px;
  font-weight: 600;
  font-size: 14px;
  transition: all 200ms ease;
  cursor: pointer;
  border: none;
}

.btn-primary:hover {
  opacity: 0.9;
}

.btn-primary:active {
  transform: scale(0.97);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #E8EDF2;
  border: 1px solid #2D3042;
  padding: 10px 20px;
  border-radius: 6px;
  font-weight: 500;
  font-size: 14px;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-secondary:hover {
  background: #242734;
  border-color: #4F8FF7;
}

/* Destructive Button */
.btn-destructive {
  background: #EF4444;
  color: white;
  padding: 10px 20px;
  border-radius: 6px;
  font-weight: 600;
  font-size: 14px;
  transition: all 200ms ease;
  cursor: pointer;
  border: none;
}

.btn-destructive:hover {
  opacity: 0.9;
}
```

### Cards

```css
.card {
  background: #1A1D27;
  border: 1px solid #2D3042;
  border-radius: 8px;
  padding: 20px;
  transition: all 200ms ease;
}

.card:hover {
  border-color: #4F8FF7;
  box-shadow: 0 0 0 1px rgba(79, 143, 247, 0.2);
}

.card-interactive {
  cursor: pointer;
}

.card-interactive:hover {
  transform: translateY(-1px);
}
```

### Inputs

```css
.input {
  padding: 10px 14px;
  background: #1A1D27;
  border: 1px solid #2D3042;
  border-radius: 6px;
  font-size: 14px;
  color: #E8EDF2;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #4F8FF7;
  outline: none;
  box-shadow: 0 0 0 3px rgba(79, 143, 247, 0.15);
}

.input::placeholder {
  color: #6B7280;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(8px);
}

.modal {
  background: #1A1D27;
  border: 1px solid #2D3042;
  border-radius: 12px;
  padding: 28px;
  max-width: 500px;
  width: 90%;
  box-shadow: 0 25px 50px rgba(0, 0, 0, 0.4);
}
```

### Badges

```css
.badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 500;
  gap: 4px;
}

.badge-pending { background: rgba(245, 158, 11, 0.15); color: #F59E0B; }
.badge-approved { background: rgba(16, 185, 129, 0.15); color: #10B981; }
.badge-denied { background: rgba(239, 68, 68, 0.15); color: #EF4444; }
```

---

## Style Guidelines

**Style:** Dark Mode (Deep Navy)

**Keywords:** Dark theme, low light, high contrast, deep black, midnight blue, eye-friendly, OLED, night mode, power efficient

**Best For:** Night-mode apps, coding platforms, entertainment, eye-strain prevention, OLED devices, low-light

**Key Effects:** Minimal glow (text-shadow: 0 0 10px), dark-to-light transitions, low white emission, high readability, visible focus

### Page Pattern

**Pattern Name:** Admin Dashboard + Chat Interface

- Two primary layouts: Sidebar Navigation (HR/Admin panel) and Full-width Chat (Employee view)
- Sidebar: dark grey (#1A1D27) with icon+text navigation items, active state via left border accent
- Chat: centered conversation with message bubbles, input bar fixed at bottom
- Data tables: compact, sortable columns, striped rows with action buttons in last column
- Modals for sensitive actions (create account, approve/deny access)
- Toast notifications for realtime events (top-right corner)
- **CTAs:** teal accent (#14B8A6) for primary actions

---

## Anti-Patterns (Do NOT Use)

- ❌ Light mode or bright backgrounds — this is a dark enterprise tool
- ❌ Consumer-friendly UI patterns (rounded everything, playful colors, decorative illustrations)
- ❌ Chat bubbles with rounded corners &gt; 12px — keep it professional
- ❌ Emojis or decorative icons in data tables

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Brand/social icons from** `lucide-react` — `lucide-react` no longer ships brand/social logos (GitHub, X/Twitter, LinkedIn, Facebook, Instagram, YouTube, Discord, etc.) and importing them breaks the build. Use `react-icons/si` (Simple Icons) for brand logos; keep Lucide/Phosphor for generic UI icons
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Domain Guidelines — Dashboard & Data UI

### Information Hierarchy

- Lead with the 3 most critical metrics — stat cards at top, large numbers, trend indicators (↑ ↓ % change).
- Use progressive disclosure: summary → detail on click/expand. Never show everything at once.
- Group related metrics spatially: financial together, engagement together, ops together.
- Color signals status, not decoration: green = healthy, amber = warning, red = critical. Be consistent.

### Data Tables

- Sort every column on header click — toggle asc/desc with a visible arrow indicator.
- Always show row count and pagination: "Showing 1–25 of 312 results".
- Freeze the header row on scroll for any table taller than the viewport.
- Zebra striping (alternating row backgrounds) improves readability in dense tables.
- Right-align numbers; left-align text — this is the universal data table convention.

### Empty & Loading States

- Every table, chart, and card needs an explicit empty state — never a blank space.
- Use skeleton loading (animated gray rectangles) for content that takes &gt; 300ms, not spinners.
- Show "Last updated X ago" on live data cards so users know freshness.

### Filters & Controls

- Filters go above the data they affect — never below.
- Applied filters must be visible as removable chips/tags at all times.
- "Clear all" must be one click.
- Date range pickers: always show the selected range as readable text beside the calendar.
- **Anti-patterns:** charts without axis labels, percentages without context (% of what?), missing tooltips on chart hover, no loading state.

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ]  No emojis used as icons (use SVG instead)

- [ ]  UI icons from a consistent set (Heroicons/Lucide/Phosphor); brand/social logos from `react-icons/si` (never `lucide-react`)

- [ ] `cursor-pointer` on all clickable elements

- [ ]  Hover states with smooth transitions (150-300ms)

- [ ]  Light mode: text contrast 4.5:1 minimum

- [ ]  Focus states visible for keyboard navigation

- [ ] `prefers-reduced-motion` respected

- [ ]  Responsive: 375px, 768px, 1024px, 1440px

- [ ]  No content hidden behind fixed navbars

- [ ]  No horizontal scroll on mobile

---

## User Preferences (authoritative)

These override any conflicting default above:

- dark UI throughout — deep navy/dark grey backgrounds, muted accent colors (teal or indigo for interactive elements), monospace or clean sans-serif typography, enterprise security tool feel — not consumer-friendly but clean and professional. Minimal form fields, modal dialogs for sensitive actions, toast notifications for realtime events.

---

## Tailwind v4 Tokens (applied to `src/index.css`)

These tokens are the rendering source of truth and are written into `src/index.css` for you. Build with them (`bg-primary`, `text-foreground`, `font-heading`, …); don't move or duplicate the `@import`/`@theme`.

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
  --font-heading: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", "Fira Code", ui-monospace, monospace;
  --color-primary: #1A3A5F;
  --color-on-primary: #FFFFFF;
  --color-secondary: #4F8FF7;
  --color-accent: #14B8A6;
  --color-background: #0F1117;
  --color-surface: #1A1D27;
  --color-surface-low: #242734;
  --color-foreground: #E8EDF2;
  --color-muted: #9CA3AF;
  --color-border: #2D3042;
  --color-destructive: #EF4444;
  --color-warning: #F59E0B;
  --color-success: #10B981;
  --color-ring: #4F8FF7;
}
```