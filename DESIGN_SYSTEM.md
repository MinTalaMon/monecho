# MonEcho design system

MonEcho pairs a five-bar sound mark with the wordmark and “The Voice of Mon People”. In this Ethno-Modern Minimalist design, the artwork, Mon titles and listening controls lead. Keep the existing landscape on the welcome screen. Show a featured podcast's own square cover beside its title. Reserve the arched silhouette, fine gold lines and small diamond repeats for branding, discovery, empty states and account pages. The textile-inspired geometry is abstract. It carries no claim of traditional symbolism. Avoid unverified emblems and keep decoration away from text and controls.

## Colour tokens

`app/globals.css` supplies the semantic Tailwind and shadcn/ui colours. Light and Dark select a colour scheme, while System follows the device. The existing one-year theme cookie provides the server-rendered preference. Use `light-dark()` tokens for paired values.

| CSS variable | Light | Dark | Use |
| --- | --- | --- | --- |
| `--background` | #FAF8F3 | #141412 | Page |
| `--card` | #FFFFFF | #1D1D1A | Content, menus and player |
| `--muted` | #F3EFE6 | #262621 | Secondary surface and hover |
| `--rail-bg` | #F7F4ED | #191916 | Sidebar |
| `--foreground` | #201E19 | #F7F4EC | Main text |
| `--muted-foreground` | #68645C | #B5B0A4 | Metadata and chart labels |
| `--border` | #E8E2D6 | #35352E | Dividers |
| `--input` | #918A7A | #827F72 | Field edges |
| `--ring` | #795A06 | #F1C657 | Keyboard focus and charts |
| `--gold-ink` | #76530A | #F2CA6B | Links and accent text |
| `--gold-wash` | #F6EAC8 | #39311F | Current and pressed surfaces |
| `--hero-bg` | #F5EDDC | #29261E | Featured surface |
| `--progress` | #A67C00 | #D4A017 | Progress and active indicators |
| `--danger` | #8B2525 | #FFAAA4 | Errors and destructive text |

Use primary yellow `#FFD600` with `#201E19` text and icons in both themes. Heritage gold `#D4A017` and deep gold `#A67C00` suit ornament and progress. Reserve Mon red `#C62828` and deep red `#8B2525` for small accents, warnings and destructive actions. Pair errors with visible messages. Use the theme-specific ink for small gold text.

## Type and spacing

Use the bundled variable DM Sans and Noto Sans Myanmar faces, weights 400–800. Keep font licences alongside the WOFF2 files. Mark Mon text with `lang="mnw"` and use normal tracking. Allow 1.9 line height in prose and rows, 1.65–1.8 in headings. Inspect above- and below-base signs in “ယေန်သၞာၚ်မန်” and “ဘာသာမန်”, including mixed-script titles.

| Role | Size |
| --- | --- |
| Featured heading | 32–48 px, 22–30 px on phones |
| Page title | 30–36 px |
| Section heading | 22–26 px, 19–20 px on compact phones |
| Show or episode title | 16–18 px |
| Body | 15–16 px |
| Metadata | 13–14 px |
| Compact navigation and small labels | 11–13 px |

Use increments of 8 px with 4 and 12 px for small gaps. Use 16–48 px fluid gutters, 24–40 px between sections and a maximum listener content width of 1400 px. Separate episode rows with one-pixel rules. Use 10–12 px corners for controls, 14–16 px for square artwork and 20 px for feature panels. Keep elevation subtle and reserve the shared shadow for raised surfaces or prominent artwork.

## Layout

Below 640 px, use a compact header, two cover columns, a 72 px inset mini player and five-item bottom navigation. Reserve 64 px plus the device safe area for navigation. At 640 px, add header search, three cover columns and side-by-side detail pages. At 1024 px, switch to five cover columns, a scrollable 224–264 px fixed sidebar and a full-width 96 px player. Reserve space for the dock in both content padding and focus scrolling. Stack the episode controls below the title on phones. Keep descriptions within 62 characters per line where practical.

## Interaction

Use 44 px touch targets for primary controls and visible gold focus outlines. Pair the current navigation marker with heavier type and `aria-current`. Retain pressed states, text labels, native disabled controls and feedback near affected fields. Use 160–180 ms transitions for hover, cover lift and disclosure entry. Respect reduced motion. Make decorative masks non-interactive and hide purely decorative icons from assistive technology. Use Lucide outlines and the local SVG mask in `--weave` to avoid extra image requests.

## Components

Use section headings and linked artwork cards for shows, linked episode rows with publication dates and durations and a creator image with an initial when no URL is supplied. Use filters with URL state so results can be bookmarked and revisited. Pair server-rendered cards with small client controls for sharing, the manual featured carousel, recent searches and menus. Keep account forms in the shared shell.

The persistent dock displays artwork, a linked title, the podcast and a yellow play or pause control. Keep transport disabled while the queue is empty. Use an accessible native range input with current and total time, gold progress and a separate buffered segment. Give transport and queue buttons a 44 px touch target. Keep speed, mute, device volume, queue, sleep and expand controls visible on desktop. The mini player uses a thin progress indicator. Its native modal has large artwork, transport, speed, sleep and queue controls with a close button and Escape dismissal. Use the same player on all listener pages. Only owner previews in Studio use separate native controls.

Show saved progress and remaining time on episode rows. Provide explicit Resume, Restart and Replay actions and announce buffering and errors. Keep the episode link and playback buttons separate for keyboard and touch access. Confirm before clearing listening history. Show separate publication and audio states, real transfer progress and an explicit cancel action. Use the podcast artwork when an episode has no cover.

Creator Studio uses the same shell, field labels, primary buttons and focus rings. Count tiles link to filtered lists. Show rows wrap on narrow screens and spell out the publication state. Keep drafts identifiable when artwork is missing. Group category checkboxes under a legend, describe image limits beside the input and provide progress, error and success text. Confirm archive and unpublish actions. Restore always returns to draft.

## Discovery controls

Use a single search field on the search page. Elsewhere the desktop header provides quick search. Keep the combobox focused as arrow keys move the active option. Enter opens that suggestion and Escape dismisses the list. Put the result type, category and order in the URL. Mixed results use rows in rank order. Single-type tabs use the existing grids and episode list. Category cards pair a Lucide symbol with the topic name, real counts and an optional description. Creator previews include public details and the latest title. On phones, stack detailed cards and keep the Explore category strip horizontally scrollable within the page.

## Community

Use compact Lucide controls on episode rows and text labels on detail pages. Pair pressed states with accessible action names and actual counts. Keep play and community buttons outside content links. Reserve at least 44 px for touch actions. The same controls appear in the expanded player. Use native modal dialogs with a visible close button for reporting and playlist selection. Confirm destructive actions. Show a private label, available duration and ordered move controls on playlists. Indent replies once. Use the text Unread alongside the yellow indicator. Keep errors close to the affected action.

## Studio analytics

Use a warm gold wash and a fine top accent for the leading metric, existing card and border tokens for supporting metrics and the high-contrast ring colour for chart marks. Show the UTC date range, comparison availability and current totals separately. Keep an em dash for undefined averages. Use responsive Recharts charts with a single labelled series, keyboard support, tooltips and expandable numeric values. No chart animation is required. Put wide episode tables inside a labelled, keyboard-focusable scroll region. On small screens use two metric columns and stacked filters and charts. Suppress retention when fewer than five distinct listeners qualify.

## Administration

The administration workspace uses the same theme, typography, Mon coverage, yellow primary action and visible focus ring. It has no player or bottom navigation. AdminShell uses a 224–264 px desktop rail from 960 px and an expandable labeled menu below. Breadcrumbs, theme and account disclosures remain in the header. Directory rows stack under 741px, keep text labels for state and wrap long identifiers. Metric cards use two columns on phones and fluid columns on larger displays. Studio charts keep accessible data tables and empty states.

Use Directory and Detail for server-rendered records, ReportDetails for private reviews and Decision for confirmations. Use native modal dialogs with a heading, target, required reason, explicit confirmation and cancel action. Keep validation feedback inside the dialog and announce saved changes in a status region. Show moderation separately from publication. Use subdued metadata, legible status text and direct links between owner, content, reports and moderation history. Never display a reporter or private notes in an inbox notice.

## Accessibility and policy surfaces

Keep the compact header usable at 320px. Preserve the main landmark, visible focus, reduced motion, local Mon font and space above the player. Include visible counts in the accessible name of compact like controls. Avoid duplicate text alternatives beside identical titles. Give dialogs keyboard dismissal, useful initial focus and a return target. Keep chart data available as text and tables. See [accessibility evidence](docs/TESTING.md).

Policy pages use the shared shell, readable line lengths, clear headings, a visible draft notice and footer links. Registration provides links before submission. Recovery screens use plain language and retry or home navigation without exposing raw exceptions. Keep sensitive forms on POST even before hydration. Prerecorded episodes still need equivalent accessible alternatives and a review process for Mon transcripts.
