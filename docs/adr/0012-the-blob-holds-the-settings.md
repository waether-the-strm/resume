# 0012. The blob holds the settings: a quiet strip that unfolds

Status: accepted, 22 Nov 2026. Decided by Jan on a rendered page with three working layouts (#124).
Amends [ADR 0010](0010-what-the-blob-holds.md), which kept language and theme out of the blob.

## Context

ADR 0010 left language and theme in the footer as "settings of the site". After seeing the blob with
its surface and the theme switch in the footer, Jan wanted both in the blob. That makes more than
two columns hold well: sound, the start, the work, language, theme, and later a site map (#91).

## Decision

- **Language and theme move into the blob.**
- **Navigation and settings are told apart.** The grid holds what leads somewhere: the start, the
  work, later the site map. Settings change the page in place: sound, theme, language.
- **A `settings` cell in the grid unfolds the settings below it, inside the blob**; the grid stays
  where it is. No second level that replaces the menu.
- **What unfolds is a quiet strip**, not three full rows: small, compact controls on one line (or
  two on a phone), each showing its current value.
- **Every change of shape is animated**: the strip unfolding, the blob growing, a value changing.
  Dynamic and finished, timed by the motion roles so the reduced profile stops them. Spacing is
  worked out, not left at the defaults of the sketch.

How this was read: Jan's words were "combo B, but with the quiet strip". B was settings unfolding
under the grid as rows; C was a strip of small toggles always visible. The reading was B's unfolding
with C's strip as what unfolds. Jan confirmed it on the first build (#129, 22 Nov 2026).

## Rejected

**A second level** (the settings replace the menu, with a way back): an extra step and a hidden
menu, for three settings.

**The strip always visible**: nothing to unfold, but the blob is taller every time it opens and the
settings compete with the navigation.

**Theme and language in the footer only** (ADR 0010): they were hard to find, and the blob is where
the reader's controls already are.

## Consequences

- Language stays a link in the markup, because it changes the address, even though it looks like a
  setting.
- The footer is no longer the fallback (Jan, 22 Nov 2026, #147). The footer's language links and
  theme switch are gone; the blob is the only place for them. Because the blob's menu used to open
  only while the tour ran, that is two changes together:
  - The blob works without the tour. With JavaScript and reduced motion the title is a real button
    and the menu, the settings, sound, theme and language behave as on the tour, by the same folding
    rules. What needs the engine shows the finished page's state: the title keeps the last stop, the
    name row stays folded, `the start` scrolls to the top.
  - Without JavaScript, language is a link in a `noscript` footer, the other launched language and
    nothing else. Theme cannot change without a script; the system's applies.
- The sound control moves from the grid to the strip, so the grid becomes navigation only.
- The first build settled four things. `settings` spans both columns, so the site map (#91) can take
  a cell beside it. The strip sits in a well of the page's colour, which separates it from the title
  of the current stop below. The language control shows the current language and links to the next,
  with the target in its accessible name. The landmark holds the blob and the `tldr` link.

## Amended, 16 Dec 2026: one setting stands in the menu

Decided by Jan on the first render of the cover (#291, #299). The cover's blob has one setting, the
theme. A `settings` row that unfolds a strip with a single control is a step that explains nothing.

- A blob with exactly one setting does not render the `settings` row. Its strip stands in the menu,
  in the same well, open whenever the menu is. The one control is a row of the well: the name at one
  end, the value at the other.
- This is a rule of the blob, counted from what it renders, not a special case of the cover. The CV
  in a stage with one launched language has the theme alone and takes the same form. With two
  settings or more nothing changes.
- A title that is one fixed label (the cover's "STRM · Jan Mirecki") sits in the middle of the blob.
  A title that names where the reader is stays on the leading edge.

Rejected: keeping the row for a single setting, so every blob unfolds the same way (a second step
for one control); the theme as a cell of the grid (ADR 0012 keeps the grid for what leads
somewhere).

## Amended, 22 Dec 2026: motion on the cover, and a notice that offers it

Decided by Jan (#520), on a render.

- **The cover's settings are the theme and the motion**, for everyone: `system`, `on`, `off`. The
  first press goes to the opposite of the system's, so it always shows something. They are two short
  controls that fit one line, so on the cover they stand in the menu without a `settings` row.
- **A visitor whose system asks for less motion is asked once** whether to turn it on for this site.
  A page cannot change the system's setting, and the browser has no prompt for it; the site's own
  setting wins over the system's (ADR 0004).
- The notice is there at once (with reduced motion there is no entrance to wait for) and stays until
  it is answered. The page behind it is lightly blurred. An answer is confirmed in the notice.
  Turning motion on changes the page under a thicker blur, without a reload, and the blur lifts from
  the finished cover.
- A press beside it does nothing; Escape keeps motion off. Once answered it does not come again in
  that browser. An address that starts the game (`?play`) does not show it.
- Its fades keep a time of their own, since the motion roles are zero there. Nothing travels.

**Rejected:** the setting only for those whose system reduces motion (harder to explain, and others
may want less motion too); a reload after turning it on (the choice would be lost where storage is
blocked).

**Open:** the cover goes away at the premiere. The setting must then be in the home page's menu.
