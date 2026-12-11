# The guide leads the eye: the design reference

Approved by Jan on 11 Dec 2026: **variant A** (a chapter card per scene), **quiet chrome**,
**split-flap** entrance; the small subtitles under the titles are dropped. Open
`guide-attention.html` in a browser; it works offline. Scroll inside the frame. Its lab bar switches
variant, entrance, chrome, device and theme.

Why: the first testers skipped the guide in the top-left corner and did not know what to look at.
Each scene now opens with its title alone, large, in the centre; the stage is dimmed; rail, blob and
tldr go quiet. Scrolling on, the title shrinks and travels to its corner while the content rises.

- Build text entrances in strm-ui (#206) and the arrival in the tour (#207).
- The lab is a sketch, not code to copy. Build with strm-ui tokens and the tour's architecture
  (`apps/site/src/scripts/tour.ts` writes attributes, the looks are in `styles/tour.css`).
- Not in the lab on purpose: the lab has one 2.2-screen scene and scrolls freely; the site has stops
  and a settle (`docs/spec/scroll-navigation.md`), so the arrival is a hold in the stop table.

## Stills of the entrances (#206)

`refs/entrances-*.png`: the demo on `/ui/primitives` at 1280 and 390, light and dark. Each sheet is
three frames: the split-flap mid-flip, landed, and the rise mid-way (English and Polish lines).
