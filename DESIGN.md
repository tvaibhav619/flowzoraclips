---
version: 1.0
name: FLOWZORA Clips — Light Editorial Studio (Vizard-Inspired)
description: >-
  Extracted from live inspection of vizard.ai and tailored for FLOWZORA Clips.
  A warm light-stone editorial studio canvas (#F4F4F3) punctuated by soft
  lavender (#F2EDFF) and blush rose (#FFEDF3) story bands, deep charcoal ink
  (#141416), slate body copy (#3C4659), and royal violet primary CTAs (#4822A5).
  Pill-shaped controls, generous negative space, crisp hairline dividers, and a
  single pastel lavender-to-pink hero mesh create a calm, modern creator studio.

colors:
  canvas: "#F4F4F3"
  surface: "#FFFFFF"
  surface-soft: "#FBFBFA"
  band-lavender: "#F2EDFF"
  band-lavender-deep: "#E7DEFF"
  band-blush: "#FFF0F5"
  ink: "#141416"
  ink-body: "#3C4659"
  ink-secondary: "#4B4B52"
  ink-muted: "#6B6E75"
  hairline: "rgba(20, 20, 22, 0.09)"
  hairline-strong: "rgba(20, 20, 22, 0.16)"
  brand-violet: "#4822A5"
  brand-violet-hover: "#3A1A87"
  brand-lilac: "#9B6EF3"
  brand-pink: "#E879B8"
  status-positive: "#0F766E"
  status-positive-bg: "#F0FDFA"
  status-warning: "#B45309"
  status-warning-bg: "#FFFBEB"
  status-danger: "#B91C1C"
  status-danger-bg: "#FEF2F2"

typography:
  display: "Plus Jakarta Sans"
  body: "DM Sans"
  mono: "IBM Plex Mono"
  devanagari: "Noto Sans Devanagari"
  hero-scale: "clamp(2.5rem, 5.4vw, 4.75rem), line-height 1.04, tracking -0.04em, weight 700"
  section-scale: "clamp(1.75rem, 3.2vw, 2.75rem), line-height 1.12, tracking -0.03em, weight 600"
  body-scale: "15px–16px, line-height 1.6, weight 400"
  mono-numbers: "IBM Plex Mono, font-variant-numeric: tabular-nums"

shapes:
  pill: "9999px"
  card-lg: "24px"
  card-md: "16px"
  card-sm: "12px"
  input-pill: "9999px"

elevation:
  flat: "1px solid rgba(20, 20, 22, 0.09)"
  composer: "0 12px 40px -12px rgba(72, 34, 165, 0.14), 0 1px 2px rgba(20, 20, 22, 0.04)"
  modal: "0 24px 64px -16px rgba(20, 20, 22, 0.22)"

layout:
  header: "One-row sticky translucent bar (3 zones: wordmark, 5 links, 1 pill CTA)"
  max-width: "1152px (max-w-6xl) for editorial bands; 960px (max-w-4xl) for FAQ & tool focus"
  rhythm:
    - "Hero + Inline Uploader Bar (pastel lavender-to-blush atmospheric mesh)"
    - "Made with FLOWZORA Clips Showcase (#F2EDFF soft lavender band)"
    - "How It Works Interactive Stepper (#F4F4F3 warm stone canvas)"
    - "Transparent 4D Scoring Matrix (#FFF0F5 soft blush band)"
    - "Daily API Quota Disclosure (#F4F4F3 quiet collapsible card)"
    - "Questions Accordion (#F4F4F3 hairline-divided list)"
    - "Bottom Editorial CTA Band (pastel radial wash)"
    - "Multi-Column Light Footer (#F4F4F3)"
---

# FLOWZORA Clips — Design System

This design system translates the airy, editorial light-mode language of `vizard.ai` into FLOWZORA Clips while keeping the core clipping tool front-and-center above the fold.

## 1. Visual Principles

- **Calm Daylight Studio**: Replace heavy dark chrome with warm alabaster (`#F4F4F3`) and crisp white (`#FFFFFF`) surfaces so uploaded video frames and creator photography carry the color.
- **Tinted Story Bands**: Alternate `#F4F4F3` neutral stone with soft `#F2EDFF` lavender and `#FFF0F5` blush bands instead of boxy card grids or thick accent stripes.
- **One High-Intent Accent**: Reserve royal violet (`#4822A5`) strictly for primary clipping actions and active states; reserve the lavender-to-pink gradient (`#9B6EF3 → #E879B8`) for the hero accent phrase and atmospheric wash.
- **Pill Geometry for Actions, Hairlines for Structure**: Primary buttons, category tabs, and the hero uploader dock use full pills (`9999px`). Structural cards and accordions use crisp `1px` hairline borders (`rgba(20,20,22,0.09)`).
- **Zero-Pill Metadata**: Keep scores, durations, dates, and tags as clean unboxed typography separated by `·` rather than capsule badge clusters.
- **Bilingual Ligature Fidelity**: Preserve `Noto Sans Devanagari` alongside `DM Sans` and `Plus Jakarta Sans` so Hindi/Hinglish transcripts render crisply with proper conjuncts.
