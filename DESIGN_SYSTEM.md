# MonEcho design system

MonEcho pairs a five-bar sound mark with a bold wordmark and the tagline “The Voice of Mon People”. Give cover art and show titles visual priority. The yellow primary action and current navigation item identify the next action and current location. Use red for error accents alongside explicit messages.

## Tokens

The CSS variables in `app/globals.css` feed Tailwind's semantic colors and the shared shadcn/ui controls. The theme disclosure offers Light, Dark and System. A one-year preference cookie supplies the initial server-rendered theme. System follows device changes through CSS color-scheme.

| Token | Light | Dark |
| --- | --- | --- |
| Background | #FAFAFA | #121212 |
| Card / surface | #FFFFFF | #1E1E1E |
| Foreground | #171717 | #FFFFFF |
| Border | #E5E7EB | #303030 |
| Muted text | #606066 | #B0B0B5 |
| Primary / foreground | #FFD600 / #171717 | #FFD600 / #171717 |
| Secondary / foreground | #C62828 / #FFFFFF | #C62828 / #FFFFFF |
| Focus ring | #765F00 | #FFD600 |

- Use local variable DM Sans and Noto Sans Myanmar at weights 400–800. Mark Mon text with `lang="mnw"`, use 1.9 line height and normal tracking. The bundled Myanmar subset includes the Mon code points used by “ယေန်သၞာၚ်မန်” and “ဘာသာမန်”. Font licenses live alongside the WOFF2 files.
- Body text is 16 px, supporting text 12–14 px, section titles 21–26 px and page titles 30–46 px. The featured heading scales from 2.05 to 3.8 rem.
- Use Tailwind's 4 px spacing unit, 16–48 px fluid gutters, 12 px card corners, 18 px featured artwork corners, pill controls, one-pixel dividers and a soft popover shadow.
- Use visible keyboard focus, native disabled controls and clear empty/error text. Show current links with aria-current. Support reduced motion by enabling the cover lift only when motion is permitted.

## Layout

Below 640 px the compact header, two-column cover grid, 68 px mini player and five-item bottom navigation share the viewport. Safe-area padding is included in the navigation height. At 640 px, add header search, three cover columns and side-by-side detail pages. At 1024 px, switch to five cover columns, a scrollable 215–265 px fixed sidebar and a full-width 92 px player. Reserve space for the dock in content padding and focus scrolling.

## Components

Use section headings and linked artwork cards for shows, linked episode rows with publication dates and durations and a creator image with an initial when no URL is supplied. Use filters with URL state so results can be bookmarked and revisited. Pair server-rendered cards with small client controls for sharing, the manual featured carousel, recent searches and menus. Keep account forms in the shared shell.

The persistent dock displays artwork, a linked title, the podcast and a yellow play or pause control. Keep transport disabled while the queue is empty. Use an accessible native range input with current and total time, yellow progress and a separate buffered segment. Give transport and queue buttons a 44 px touch target. Keep speed, mute, device volume, queue, sleep and expand controls visible on desktop. The mini player uses a thin progress indicator. Its native modal has large artwork, transport, speed, sleep and queue controls with a close button and Escape dismissal. Use the same player on all listener pages. Only owner previews in Studio use separate native controls.

Show saved progress and remaining time on episode rows. Provide explicit Resume, Restart and Replay actions and announce buffering and errors. Keep the episode link and playback buttons separate for keyboard and touch access. Confirm before clearing listening history. Show separate publication and audio states, real transfer progress and an explicit cancel action. Use the podcast artwork when an episode has no cover.

Creator Studio uses the same shell, field labels, primary buttons and focus rings. Count tiles link to filtered lists. Show rows wrap on narrow screens and spell out the publication state. Keep drafts identifiable when artwork is missing. Group category checkboxes under a legend, describe image limits beside the input and provide progress, error and success text. Confirm archive and unpublish actions. Restore always returns to draft.

## Discovery controls

Use a single search field on the search page. Elsewhere the desktop header provides quick search. Keep the combobox focused as arrow keys move the active option. Enter opens that suggestion and Escape dismisses the list. Put the result type, category and order in the URL. Mixed results use rows in rank order. Single-type tabs use the existing grids and episode list. Category cards pair a Lucide symbol with the topic name, real counts and an optional description. Creator previews include public details and the latest title. On phones, stack detailed cards and keep the Explore category strip horizontally scrollable within the page.

## Community

Use compact Lucide controls on episode rows and text labels on detail pages. Pair pressed states with accessible action names and actual counts. Keep play and community buttons outside content links. Reserve at least 44 px for touch actions. The same controls appear in the expanded player. Use native modal dialogs with a visible close button for reporting and playlist selection. Confirm destructive actions. Show a private label, available duration and ordered move controls on playlists. Indent replies once. Use the text Unread alongside the yellow indicator. Keep errors close to the affected action.

## Studio analytics

Use yellow for the qualified plays tile, existing card and border tokens for supporting metrics and the high-contrast ring colour for chart marks. Show the UTC date range, comparison availability and current totals separately. Keep an em dash for undefined averages. Use responsive Recharts charts with a single labelled series, keyboard support, tooltips and expandable numeric values. No chart animation is required. Put wide episode tables inside a labelled, keyboard-focusable scroll region. On small screens use two metric columns and stacked filters and charts. Suppress retention when fewer than five distinct listeners qualify.
