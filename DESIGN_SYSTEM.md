# MonEcho design system

The Voice of Mon People. The identity pairs a compact sound-wave mark with a bold wordmark. Use the warm yellow for the brand and primary actions. A restrained editorial layout gives Mon-language titles space to breathe.

| Token | Light | Dark |
| --- | --- | --- |
| Canvas | #FAFAFA | #121212 |
| Surface | #FFFFFF | #1E1E1E |
| Text | #121212 | #FAFAFA |
| Primary / text on primary | #FFD600 / #121212 | #FFD600 / #121212 |
| Secondary red | #C62828 | #C62828 |

Use white on solid red and dark ink on yellow. Use text and icons together for error or status signals. Follow the device theme in the foundation. A personal theme preference belongs to the layout phase.

## Type and space

Use locally available Geist or system sans for interface text. For Mon script prefer Noto Sans Myanmar, Myanmar Text and compatible system fallbacks. Mark Mon content with lang="mnw", allow wrapping and give Mon text at least 1.8 line height. Avoid tracking adjustments on Mon script. Use a four-pixel spacing scale with 16–24 px mobile gutters and wider desktop margins.

## Layout and components

Use one column on compact screens. In the layout phase introduce a desktop sidebar, bottom navigation on mobile, cover-art cards and compact episode lists. Use the same visual hierarchy for studio and admin forms. Keep loading placeholders stable and empty states actionable.

Keep a persistent mini player above the mobile navigation. Provide an expanded view for queue, speed and seek controls. Label all icon controls, expose playback state, support keyboard activation and use a labeled native range input for seeking.

Provide visible focus, semantic headings, skip navigation when repeated navigation is present, large touch targets and reduced-motion support. Check both themes, keyboard navigation and narrow screens before shipping UI changes.
