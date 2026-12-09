---
name: "Fix It & Build"
description: "Editorial magazine and modern maker backoffice design system combining warm off-white surfaces, Fraunces editorial serif, Inter UI sans, and a confident deep amber accent."
---

## Overview

Fix It & Build is a modern, content-first editorial magazine and maker publication paired with a focused, high-density admin backoffice. The public reading experience is calm, airy, and unhurried—anchored by generous whitespace, refined serif headlines, and crisp photography—while ad placements sit in fixed, clearly labeled containers that never cause layout shift. The backoffice shares the exact same typographic voice and amber accent but shifts into a structured, Linear/Vercel-inspired workspace with tight spacing, tabular metrics, and clear status hierarchy.

## Colors

The palette pairs a warm off-white reading canvas (`#FAFAF7`) and near-black editorial ink (`#111111`) with a confident deep amber-orange brand accent (`#E8590C`) and muted slate secondary tones. Dark mode shifts to deep charcoal (`#0E0F11`) rather than pure black to prevent halation during long-form reading and backoffice sessions.

- **Accent & Primary:** `#E8590C` serves as the signature brand accent for highlights, active indicators, and large display moments. For WCAG AA normal-text contrast on solid buttons and links, `primary` uses `#C2410C` in light mode and `#FB923C` in dark mode.
- **Secondary (Slate):** Muted slate (`#475569` light / `#94A3B8` dark) handles metadata, bylines, captions, and secondary controls.
- **Category Chips:** Each editorial category uses a distinct soft tinted pill surface with high-contrast ink.

```yaml
colors:
  accent: "#E8590C"
  success: "#15803D"
  warning: "#B45309"
  error: "#B91C1C"
  cat-diy-bg: "#FEF3C7"
  cat-diy-text: "#92400E"
  cat-home-bg: "#DCFCE7"
  cat-home-text: "#166534"
  cat-tech-bg: "#E0F2FE"
  cat-tech-text: "#075985"
  cat-tools-bg: "#EDE9FE"
  cat-tools-text: "#5B21B6"
  cat-build-bg: "#FFE4E6"
  cat-build-text: "#9F1239"
  cat-guides-bg: "#F1F5F9"
  cat-guides-text: "#334155"
  light:
    primary: "#C2410C"
    on-primary: "#FFFFFF"
    primary-container: "#FFF0E6"
    on-primary-container: "#7C2D12"
    secondary: "#475569"
    on-secondary: "#FFFFFF"
    secondary-container: "#F1F5F9"
    on-secondary-container: "#1E293B"
    surface: "#FAFAF7"
    surface-container-low: "#F4F4EF"
    surface-container: "#FFFFFF"
    surface-container-high: "#EAEAE3"
    on-surface: "#111111"
    on-surface-variant: "#475569"
    outline: "#94A3B8"
    outline-variant: "#E2E2DA"
  dark:
    primary: "#FB923C"
    on-primary: "#1C0A00"
    primary-container: "#431407"
    on-primary-container: "#FFEDD5"
    secondary: "#94A3B8"
    on-secondary: "#0E0F11"
    secondary-container: "#1E2229"
    on-secondary-container: "#CBD5E1"
    surface: "#0E0F11"
    surface-container-low: "#14161A"
    surface-container: "#1A1D22"
    surface-container-high: "#242830"
    on-surface: "#F3F3EE"
    on-surface-variant: "#94A3B8"
    outline: "#64748B"
    outline-variant: "#262A33"
```

## Typography

Headlines use **Fraunces**, an expressive optical-size editorial serif, paired with **Inter** for UI controls, metadata, and long-form body copy. **JetBrains Mono** supports tabular data, ad slot dimensions, and technical specs. Article body copy sits at `19px` with `1.7` line height and a ~70-character measure (`max-w-prose`).

Use thin-line inline SVGs (Lucide style, `1.5px` stroke width, `currentColor`) for all icons across both the public magazine and the admin backoffice.

```yaml
typography:
  display-lg:
    fontFamily: "Fraunces"
    fontSize: 48px
    fontWeight: 600
    lineHeight: 54px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Fraunces"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: "Fraunces"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: "Fraunces"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.01em
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
  body-article:
    fontFamily: "Inter"
    fontSize: 19px
    fontWeight: 400
    lineHeight: 32px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.06em
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

The public magazine uses a 12-column fixed-max-width grid (`1280px` max container with `24px` page padding and `32px` column gutters) so editorial columns and fixed `300px` ad rail tracks align cleanly without shifting. The admin backoffice uses a persistent `240px` left sidebar and a fluid main canvas with compact `16px–24px` gutters. Interactive controls maintain a minimum `44px` tap target on public pages.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`surface` → `surface-container-low` → `surface-container`) paired with crisp `1px` `outline-variant` borders and very soft, diffused ambient shadows (`0 2px 12px rgba(17, 17, 17, 0.04)`). Cards lift gently (`-2px`) on hover while cover images scale subtly (`1.03x`) inside `overflow-hidden` frames. Sticky headers use a translucent surface with `backdrop-blur-md` and a `1px` bottom hairline.

## Shapes

Cards, featured images, and ad containers use generous `12px–16px` rounded corners (`rounded-md` / `rounded-lg`) in the public magazine, while category chips and primary pills use `rounded-full`. In the denser admin backoffice, interactive controls and table containers step down to `8px–12px` (`rounded-DEFAULT` / `rounded-md`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp, calm, and restrained. Card hover lifts and image zooms animate `transform` and `opacity` only, honoring `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  card-lift:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  image-zoom:
    duration: 400ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Knowledgeable, practical, calm, and encouraging—never hype-driven or clickbait. Write like a master craftsperson explaining a repair or build over coffee.
- **Capitalisation:** Sentence case for headlines, navigation, buttons, and table headers; uppercase tracking (`0.06em`) reserved strictly for category pill chips and "ADVERTISEMENT" / "SPONSORED BY" labels.
- **Numbers & Dates:** Use `tabular-nums` for read times, dates, ad dimensions, and backoffice metrics.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
