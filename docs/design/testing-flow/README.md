# Testing flow v2: the design reference

Approved by Jan on 11 Dec 2026. Open the HTML files in a browser; they work offline.

- `feedback-flow.html` is **the reference for issues B, C and D**. It shows the whole flow: the
  welcome in sections, reading with no button, the unlock at the end (achievement card, confetti,
  the lock that shakes and bursts open, the arrow to the button), the panel with the form and "About
  this test", the next visit, desktop and phone, light and dark, reduced motion. Use the lab bar to
  switch states.
- `feedback-button.html` is the button exploration. Variant **A′** was chosen.
- `refs/`:
  - `feedback-button-target-jan.png`: Jan's target for the button.
  - `feedback-button-nested-pill-avoid.png`: what to avoid, a pill inside a pill.
  - `feedback-button-phone-broken.png`: the first phone attempt, broken.
  - `feedback-bar-before.png`: the bar it replaces.
  - `lab-v2-*.png`: stills of the approved flow.

The lab is a sketch, not code to copy. Build with strm-ui tokens and patterns (`.ui-overlay`,
`ui-expand`) and follow `.claude/skills/interaction-coherence/SKILL.md` and the strm-ui skill
(radii, motion).
