# 0017. Labs live on rebuild, behind a flag

Amended 20 Dec 2026 by ADR 0025: production no longer leaves the lab out; it ships it under
`/_/lab/`, behind the private part's gate. `showsLab` is gone.

Status: accepted, 16 Dec 2026, by Jan. He answered "on rebuild, behind a flag" when asked how `/lab`
should come out (#305).

## Context

The first lab, the pill that splits (ADR 0016), was built on a branch of its own, `lab/split-pill`,
because labs were meant to stay off `rebuild`: the `CLAUDE.md` table said "lab branches only". Jan
then said two things. The pill is going into the site, so its modules move to `rebuild` anyway. And
he wants `/lab` to be a place: the home of his experiments, which he may later open to others to
play with.

A lab is a page of the site on the real tokens, components and fonts (the `motion-lab` skill). On
its own branch it drifts from `rebuild` as soon as either moves, and the bench and the thing it
tunes can no longer be the same code.

## Decision

- **Labs are on `rebuild`.** `apps/site/src/pages/lab/` holds `/lab/`, a list of the experiments,
  and one bench per experiment. The bench imports the same modules the site ships; only the panel
  (`apps/site/src/lab/<name>/`) is the lab's own.
- **Behind a flag.** `showsLab(stage)` in `lib/stage.ts` (ADR 0013): previews and local builds have
  the lab, production does not. Production builds the pages and removes `lab/` after the build
  (`removedWhenLabIsHidden`, `lib/stage-files.ts`), as it does with `/cover/`. The flag goes when
  Jan opens the lab to everyone.
- **Never indexed.** `/lab` and everything under it is `noindex` on every build and stays out of the
  sitemap (`lib/indexing.ts`), like `/ui`. The lab is to be played with, not found.
- **A lab branch is still allowed** for an experiment that may be thrown away. Once it is kept, it
  moves to `rebuild` by this record.

## Options rejected

- **Labs stay on lab branches.** Each lab drifts from `rebuild`, and the bench cannot import the
  code the site ships; Jan wants the lab to be a place that stays.
- **The lab in production from the start, unindexed.** Open to anyone with the address before Jan
  has decided that he wants that. The flag costs one function and one line in the build.
- **Labs under `/ui`.** `/ui` documents the design system as it is; the lab is where things are
  tried before they are part of it.

## Consequences

- Every experiment on `/lab` is in CI: type checked, its tests run, its page built. A lab that is
  abandoned is deleted, not left to rot.
- The `CLAUDE.md` table and the `motion-lab` skill say labs live on `rebuild`.
- The modules of an experiment that ships live with the site's scripts
  (`apps/site/src/scripts/<name>/`), not in the lab folder.
