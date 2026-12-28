---
name: الحرمين جروب
description: Arabic-first storefront of an authorized home-appliance dealer in Egypt.
colors:
  primary: "oklch(0.42 0.128 255)"
  primary-hover: "oklch(0.36 0.124 255)"
  primary-soft: "oklch(0.955 0.021 254)"
  primary-foreground: "oklch(0.99 0.003 250)"
  accent: "oklch(0.79 0.148 76)"
  accent-hover: "oklch(0.73 0.152 70)"
  accent-soft: "oklch(0.965 0.036 84)"
  accent-foreground: "oklch(0.245 0.045 70)"
  sale: "oklch(0.575 0.213 27.5)"
  sale-soft: "oklch(0.96 0.026 25)"
  sale-foreground: "oklch(0.99 0.003 250)"
  success: "oklch(0.545 0.118 162)"
  success-soft: "oklch(0.955 0.032 165)"
  background: "oklch(0.985 0.002 250)"
  surface: "oklch(0.975 0.004 250)"
  surface-raised: "oklch(1 0 0)"
  surface-sunken: "oklch(0.955 0.006 250)"
  secondary: "oklch(0.962 0.007 250)"
  secondary-foreground: "oklch(0.275 0.035 265)"
  foreground: "oklch(0.205 0.028 265)"
  muted-foreground: "oklch(0.525 0.026 258)"
  border: "oklch(0.918 0.008 253)"
  brand-navy: "oklch(0.224 0.054 259)"
  brand-gold: "oklch(0.706 0.108 74.5)"
  brand-gold-light: "oklch(0.861 0.11 85.3)"
  brand-gold-deep: "oklch(0.609 0.107 73.8)"
typography:
  display:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.333
  product-title:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 600
    lineHeight: 1.375
  price:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.556
    fontFeature: "lnum, tnum"
  body:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.429
    fontFeature: "lnum, tnum"
  prose-heading:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
  prose:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.85
  label:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.333
  micro:
    fontFamily: "Cairo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  section: "40px"
  section-lg: "48px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "oklch(0.42 0.128 255 / 0.9)"
  button-primary-lg:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 24px"
  button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 24px"
  button-accent-hover:
    backgroundColor: "{colors.accent-hover}"
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-outline-hover:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  button-ghost-hover:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    rounded: "{rounded.md}"
    height: "40px"
  input:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "4px 12px"
  card-product:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "16px"
  badge-sale:
    backgroundColor: "{colors.sale}"
    textColor: "{colors.sale-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  badge-new:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  badge-unavailable:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  count-badge:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
    rounded: "{rounded.full}"
    height: "18px"
    width: "18px"
    padding: "0 4px"
  chip-pill:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.full}"
    padding: "8px 16px"
  chip-pill-hover:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  tab-bar-item:
    textColor: "{colors.muted-foreground}"
    typography: "{typography.micro}"
    height: "64px"
  tab-bar-item-active:
    textColor: "{colors.primary}"
  campaign-tile-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.2xl}"
    padding: "32px"
  campaign-tile-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
    rounded: "{rounded.2xl}"
    padding: "32px"
  brand-hero:
    backgroundColor: "{colors.brand-navy}"
    textColor: "oklch(1 0 0)"
---

# Design System: الحرمين جروب

<!-- impeccable:design-map -->
Name: الحرمين جروب
Colors: primary: primary oklch(0.42 0.128 255); secondary: accent oklch(0.79 0.148 76); tertiary: sale oklch(0.575 0.213 27.5); neutral: background oklch(0.985 0.002 250) (+22 more in the sidecar)
Fonts: Cairo (display, headline, title, product-title, price, body, prose-heading, prose, label, micro)
Spacing: xs 4px, sm 8px, md 16px, lg 24px, xl 32px, section 40px, section-lg 48px
Radius: sm 6px, md 8px, lg 10px, xl 14px, 2xl 18px, full 9999px
North Star: "The Trusted Showroom"
Rules:
- The Sign Over the Door Rule. ALHARMAN Navy and Gold belong to the wordmark and the brand hero only.
- (+7 more)
Elevation:
- Card Lift: 0 8px 28px -8px oklch(0.42 0.128 255 / 0.25)
- Header Settle: 0 10px 30px -18px oklch(0.205 0.028 265 / 0.35)
- Menu Float: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)
- Resting Hint: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)
- (+1 more)
Don't:
- Don't let the site look like a flash-sale marketplace: no red banners, no stacked countdowns, no discount shouted on every card.
- Don't drift into luxury-boutique gold-on-black; gold is the sign, not the shop floor.
- Don't ship template SaaS defaults: no stock shadcn greys, no purple gradients, no `hover:bg-accent` flashing amber.
- Don't use Discount Red for counts, sections or decoration; it marks urgency, discounts and removals only.
- Don't split Arabic into per-letter spans to animate it.
- Don't animate the `translate` or `scale` properties in a keyframe; a filled animation on them silently kills every Tailwind hover lift.
- Don't put `reveal` inside a horizontal rail or nest it inside a `Section`.
- Don't replace, redraw or approximate the ALHARMAN mark, and don't add the triangle mark to the lockup until the designer's vector is supplied.
- Don't add a second typeface, or Arabic-Indic digits in prices and counts.
- Don't give a resting card a shadow; borders carry structure, and shadows answer state.
- Don't run a one-sided bar down a rounded box (`border-r-4` on a card, callout or quote); use a full border and a wash, and let the leading icon carry the meaning.
- Don't put an eyebrow, kicker or tag pill above a heading; the heading carries its own weight.
- Don't nest a card inside a card.
- Don't set functional text below 11px.
Full: .impeccable/design-full.md (read a section when you need its detail)
