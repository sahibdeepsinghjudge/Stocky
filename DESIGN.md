---
name: Stocky
description: A family pantry tracker whose jar mascot shows how stocked the home is.
colors:
  stocky-indigo: "#5B4FE9"
  stocky-indigo-pressed: "#4B3FD9"
  stocky-indigo-text: "#4B3FD9"
  indigo-mist: "#EEEDFD"
  indigo-faded: "#B9B4F4"
  jar-honey: "#FFC93C"
  shelf-grey: "#F2F2F7"
  card-white: "#FFFFFF"
  ink: "#1C1C1E"
  ink-secondary: "#6B6B72"
  ink-tertiary: "#8E8E93"
  chevron-grey: "#C7C7CC"
  hairline: "#E5E5EA"
  lavender-border: "#E0DEEF"
  field-grey: "#E9E9EF"
  track-grey: "#ECECF1"
  plenty-green: "#15803D"
  plenty-tint: "#E6F6EC"
  soon-amber: "#A15C00"
  soon-tint: "#FFF1D6"
  low-red: "#D93036"
  low-tint: "#FDECEC"
  suggest-cream: "#FFF6E5"
  suggest-brown: "#8A4E00"
  meter-plenty: "#34C759"
  meter-soon: "#FFB020"
  meter-low: "#F2555A"
  night-indigo: "#7468FF"
  night-indigo-text: "#A8A1FF"
  night-ground: "#000000"
  night-card: "#1C1C1E"
typography:
  display:
    fontFamily: "Nunito Black (Android, web), SF Pro Rounded (iOS)"
    fontSize: "34px"
    fontWeight: 900
    lineHeight: "40px"
    letterSpacing: "-0.6px"
  title:
    fontFamily: "Nunito ExtraBold (Android, web), SF Pro Rounded (iOS)"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: "28px"
    letterSpacing: "-0.2px"
  headline:
    fontFamily: "System sans (Roboto, SF Pro)"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "22px"
  body:
    fontFamily: "System sans (Roboto, SF Pro)"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "24px"
  callout:
    fontFamily: "System sans (Roboto, SF Pro)"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "21px"
  footnote:
    fontFamily: "System sans (Roboto, SF Pro)"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
  label:
    fontFamily: "System sans (Roboto, SF Pro)"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "18px"
  wordmark:
    fontFamily: "Nunito Black (Android, web), SF Pro Rounded (iOS)"
    fontWeight: 900
    letterSpacing: "-0.8px"
rounded:
  field: "14px"
  button: "18px"
  card: "22px"
  sheet: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.stocky-indigo}"
    textColor: "{colors.card-white}"
    typography: "{typography.headline}"
    rounded: "{rounded.button}"
    height: "56px"
    padding: "0 20px"
  button-primary-disabled:
    backgroundColor: "{colors.indigo-faded}"
    textColor: "{colors.card-white}"
  button-secondary:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.stocky-indigo-text}"
    typography: "{typography.headline}"
    rounded: "{rounded.button}"
    height: "56px"
    padding: "0 20px"
  button-plain:
    textColor: "{colors.stocky-indigo-text}"
    height: "44px"
  text-field:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    height: "54px"
    padding: "0 16px"
  inline-field:
    backgroundColor: "{colors.field-grey}"
    textColor: "{colors.ink}"
    rounded: "12px"
    height: "46px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.card-white}"
    rounded: "{rounded.card}"
    padding: "16px"
  chip-action:
    backgroundColor: "{colors.indigo-mist}"
    textColor: "{colors.stocky-indigo-text}"
    rounded: "{rounded.pill}"
    height: "34px"
    padding: "0 12px"
  chip-filter:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "34px"
    padding: "0 16px"
  chip-filter-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.shelf-grey}"
  pill-add:
    backgroundColor: "{colors.indigo-mist}"
    textColor: "{colors.stocky-indigo-text}"
    rounded: "{rounded.pill}"
    height: "32px"
  status-on-list:
    backgroundColor: "{colors.plenty-tint}"
    textColor: "{colors.plenty-green}"
    rounded: "{rounded.pill}"
    height: "32px"
  tab-bar:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.ink-tertiary}"
---

# Design System: Stocky

## Overview

**Creative North Star: "The Friendly Jar"**

Every screen takes after the mascot. Stocky's jar is round-shouldered, white with an indigo tile and a honey lid, and the level of its contents tells you at a glance how stocked the home is. The interface works the same way: soft, rounded shapes; one confident indigo; warm honey kept for the brand mark; and stock level shown as fill (meters, the jar, coloured status words) rather than as numbers you have to read.

The system is calm underneath and cheerful on top. White cards sit on a cool shelf-grey ground with no shadows. Headings use a rounded heavy face (Nunito Black / SF Pro Rounded) that echoes the jar's curves, while everything you read and tap uses the plain system sans for speed. Colour carries meaning: indigo is "you can act here", and green, amber and red only ever describe stock. Personality comes from the jar, the item icons, small sounds and haptics, and motion that moves things where they belong. It never comes from decoration.

Density is relaxed, phone-first and portrait only, with large touch targets for one-handed use in a kitchen or shop aisle. Light and dark are both first-class. Dark follows the system with elevated greys and a lifted indigo.

**Key Characteristics:**
- Rounded heavy display type over a plain system body.
- One action colour (Stocky Indigo); status colours reserved for stock.
- Flat white cards on shelf-grey; depth from tone, not shadow.
- Generous radii that grow with the size of the object (14 → 18 → 22 → 28).
- Stock shown as fill: meters, the jar, coloured status words.
- Playful motion through what moves, never through bounce.

## Colors

One saturated indigo on a cool neutral base, with a separate stock-status set that never mixes with branding.

### Primary
- **Stocky Indigo** (`stocky-indigo`): primary buttons, the add button, selected tab, focus borders, ticked checkboxes, the wordmark, and the app-icon tile behind the jar. In dark mode it lifts to **Night Indigo** (`night-indigo`).
- **Stocky Indigo, pressed / text** (`stocky-indigo-pressed`, `stocky-indigo-text`): a deeper indigo for pressed states and for indigo text on white, where the base indigo is a little light. Dark mode uses **Night Indigo Text** (`night-indigo-text`).
- **Indigo Mist** (`indigo-mist`): soft fills for action chips, "+ List" pills, stepper buttons, the pause banner and the new-row highlight.
- **Indigo Faded** (`indigo-faded`): the disabled primary button.

### Secondary
- **Jar Honey** (`jar-honey`): the jar's lid and contents in the classic mascot. It is a brand colour, not a UI colour.

### Tertiary: stock status
- **Plenty Green / tint** (`plenty-green`, `plenty-tint`): well stocked, "On list", success messages.
- **Soon Amber / tint** (`soon-amber`, `soon-tint`): running low in a day or two; the "You might be short on" card uses **Suggest Cream / Brown** (`suggest-cream`, `suggest-brown`).
- **Low Red / tint** (`low-red`, `low-tint`): finished or runs out today; errors.
- **Meter fills** (`meter-plenty`, `meter-soon`, `meter-low`): the bright bar colours inside stock meters. They stay the same in light and dark.

### Neutral
- **Shelf Grey** (`shelf-grey`): the screen ground everything sits on. **Night Ground** (`night-ground`) in dark mode.
- **Card White** (`card-white`): cards, list groups, the tab bar and fields on grey. **Night Card** (`night-card`) in dark mode.
- **Ink / Ink Secondary / Ink Tertiary** (`ink`, `ink-secondary`, `ink-tertiary`): body text; supporting text and labels; placeholders, ticked items and quiet icons.
- **Field Grey** (`field-grey`): inline inputs and amount pills sitting inside white cards.
- **Hairline** (`hairline`): row dividers inside cards. **Lavender Border** (`lavender-border`): the secondary button outline.
- **Track Grey / Chevron Grey** (`track-grey`, `chevron-grey`): empty meter tracks and switch tracks; unticked checkbox rings.

### Named Rules
**The Status Is Sacred Rule.** Green, amber and red describe stock level only. Never use them for branding, decoration or a primary action.

**The One Voice Rule.** Stocky Indigo is the only colour that says "tap me". Secondary actions are indigo text on white or on Indigo Mist, never a second accent.

**The Honey Stays On The Jar Rule.** Jar Honey belongs to the mascot and logo. It never fills a button, banner or background.

## Typography

**Display Font:** Nunito Black / ExtraBold / Bold, bundled on Android and web; SF Pro Rounded (`ui-rounded`) on iOS.
**Body Font:** the platform system sans (Roboto on Android, SF Pro on iOS).

**Character:** A chunky rounded display face carries the jar's warmth into headings and the wordmark. The plain system sans keeps lists, amounts and controls fast to read and native-feeling.

### Hierarchy
- **Display** (900, 34/40, −0.6): one screen title per screen ("Pantry", "Shopping List").
- **Title** (800, 22/28, −0.2): section titles ("Running low"), prompt questions ("Is the milk finished?"), sheet titles.
- **Headline** (600, 17/22): item names, card headings, button labels.
- **Body** (400, 17/24): inputs and reading text.
- **Callout** (400, 15/21): supporting sentences and empty-state copy, in Ink Secondary.
- **Footnote** (400, 13/18): metadata such as "2 kg left · 3 people" and hints.
- **Label** (600, 13/18): field labels and section labels; set in uppercase with +0.3 tracking when used as a list-section label ("WELL STOCKED · 12").
- **Wordmark** (Nunito Black 900, −0.8, Stocky Indigo): the lowercase "stocky" beside the jar.

### Named Rules
**The Round Heads, Plain Hands Rule.** The rounded face is for titles and the wordmark only. Anything you read in a list or tap stays in the system sans.

## Layout

A single portrait column. Screen content has a 20px side gutter (`xl`) and a 16px vertical gap between blocks (`lg`). Horizontal scrollers (low-stock cards, category chips) bleed to the screen edge and keep the 20px inset on their first item. Every screen opens with the brand bar (jar plus wordmark, 52px), then a header row with the display title on the left and round icon buttons (40–44px) on the right. Primary actions sit in a footer pinned above the keyboard and the safe area.

Spacing steps are 4, 8, 12, 16, 20, 28 (`xs`–`xxl`). List rows are at least 58px tall; tap targets are never under 32px and gain hit slop when small.

## Elevation & Depth

Flat by default, layered by tone. The ground is Shelf Grey, content sits on Card White, and controls inside cards use Field Grey. Rows inside a card are divided by hairlines, never by gaps or shadows. Shadows exist only where an object must lift off any background: the mascot's app-icon tile, the switch thumb and the welcome hero.

### Shadow Vocabulary
- **Jar tile lift** (`0 [5% of size]px [14% of size]px rgba(30,27,75,0.2)`, alpha 0.5 in dark): the indigo tile behind the mascot, scaled to its size.
- **Hero lift** (`0 8px 22px rgba(30,27,75,0.22)`): large brand moments on the welcome screen.
- **Thumb** (`0 2px 4px rgba(0,0,0,0.18)`): the white switch thumb.

### Named Rules
**The Tone Not Shadow Rule.** Cards never cast shadows. If something needs to stand out, give it a tint (Indigo Mist, a status tint), not elevation.

## Shapes

Soft, rounded and jar-like. Radius grows with the size of the object: fields 14px, buttons 18px, cards and list groups 22px, sheets 28px. Chips, pills, amount badges, checkboxes and icon buttons are fully round. Item icons sit on soft rounded tiles tinted by category (veggies green, dairy blue, staples wheat and so on). Borders are rare: a 1px lavender outline on secondary buttons, and a 2px ring on fields (transparent at rest, indigo on focus, red on error).

## Components

Soft and tappable: big rounded targets that dip slightly when pressed, friendly and never fussy.

### Buttons
- **Shape:** rounded rectangle (18px), 56px tall, full-width in footers.
- **Primary:** Stocky Indigo with a white headline label; Indigo Faded when disabled; a spinner replaces the label while loading.
- **Secondary:** Card White with a 1px lavender border and an indigo label.
- **Plain:** an indigo label only, 44px tall.
- **Press:** every button dips to 97% scale in 90ms and eases back in 220ms, with a light haptic. No colour flash and no bounce.

### Chips
- **Action chips** (suggestions, quick adds): Indigo Mist, an indigo semibold label, optional emoji, 34px, fully round.
- **Filter chips** (pantry categories): Card White with an ink label; selected flips to an ink fill with a shelf-grey label.
- **Status pills:** "+ List" in Indigo Mist; "✓ On list" in Plenty tint with green text.

### Cards / Containers
- **Corner Style:** 22px.
- **Background:** Card White on Shelf Grey; prompt and suggestion cards may use Indigo Mist or Suggest Cream.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Internal Padding:** 16px sides; list rows inside are divided by hairlines.

### Inputs / Fields
- **Form fields:** Card White, 14px radius, 54px tall, 17px medium text, with a label above and a hint or error below.
- **Inline fields** (inside cards: list add, search): Field Grey, 12px radius, 40–46px tall.
- **Focus / Error:** a 2px Stocky Indigo ring on focus and Low Red on error; the caret and selection are indigo.

### Navigation
- **Tab bar:** Card White with a hairline top border and three custom-drawn tabs (Pantry jar, list, settings), 11px semibold labels. Active tabs are Stocky Indigo with a soft fill inside the icon; inactive tabs are Ink Tertiary. A red count badge shows items left to buy.
- **Brand bar:** on every screen. Tapping the jar makes it tilt and say a line about the pantry in a dark speech bubble.
- **Sheets:** Add, details and unlock open as 92% form sheets with a 28px corner and a grabber.

### Stock Meter (signature)
A 6px fully round track in Track Grey, filled with the item's status colour. The width eases to the new level over 450ms when stock changes.

### Stocky the Jar (signature)
The mascot drawing is shared by the app icon and the character. Its contents rise and fall with how stocked the home is (the brand bar's jar averages the whole pantry), and its mood (happy, excited, thinking, sad) follows what's happening. It comes in eight colour variants that each person picks for their avatar. Only one animated (blinking) jar appears per screen.

### List Row
A circular checkbox, a category-tinted item icon, the name in headline weight, an amount pill in Field Grey and a quiet delete icon. Ticking fills the circle, draws the checkmark and sweeps a line through the name; ticked rows move to "In the cart".

## Do's and Don'ts

### Do:
- **Do** put screens on Shelf Grey with Card White groups, and divide rows with hairlines.
- **Do** use Stocky Indigo for the single primary action on a screen and Indigo Mist for secondary, tappable fills.
- **Do** show stock as fill and status colour (meter, jar, "~2 days left" in amber) rather than as a bare number.
- **Do** use the rounded display face only for screen titles, section titles and the wordmark.
- **Do** design every colour for both light and dark using the paired tokens.
- **Do** animate with eased timing (fast start, gentle settle; exits quicker than entrances), and let the system "remove animations" setting switch it off.

### Don't:
- **Don't** use green, amber or red for anything except stock status and errors.
- **Don't** fill buttons, banners or backgrounds with Jar Honey.
- **Don't** add shadows to cards or list groups.
- **Don't** use springs, bounce or overshoot in motion (a user decision).
- **Don't** put more than one blinking, animated jar on a screen.
- **Don't** use square corners: the smallest radius on a surface is 12px, and controls are fully round.
