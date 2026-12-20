# 0025. The private part of the site, /\_/, behind GitHub

Status: proposed, 19 Dec 2026. Jan asked for one private place on production for his panels and for
pages that are on strm.dev but not yet public, signed in with his GitHub account only. The structure
and the recommended gate below wait for his choice.

## Context

Until now the private things were scattered and each had its own lock:

- the feedback panel at `/_feedback-review` and its API under `/api/` (notes, invitations, the
  game's board), behind HTTP Basic auth on one shared password (#174);
- `/lab/`, `/ui/`, `/cover/` and `/work/*`, which a production build does not ship at all
  (`showsLab`, `showsWork`, ADR 0013 and 0017), so they exist only on previews.

Basic auth was chosen because Cloudflare Access can gate a path only on a hostname in a Cloudflare
zone, and the Worker lived on workers.dev. Since `v2.0.0` (17 Dec) strm.dev is that zone.

## Decision

- **One prefix, `/_/`.** Everything private lives under it: `/_/` is an index of what is there,
  `/_/feedback/` is the panel, `/_/api/...` is its API (the feedback list, a session's delete, the
  invitations, the board's Hide, the usage rows `/_/api/usage.json`). The old `/_feedback-review`
  redirects to `/_/feedback/`. The public APIs (`/api/telemetry`, `/api/board`, `/api/board/runs`)
  stay where they are. The Worker runs first for `/_` and `/_/*` (`run_worker_first`).
- **One gate in front of all of it** (`authorize` in `src/worker/feedback-auth.ts`). Anything under
  `/_/` passes it before the Worker looks at the address, so an outsider cannot tell a page that
  exists from one that does not. Every answer, refusals and misses included, is `no-store`,
  `noindex` and cannot be framed.
- **The gate on strm.dev is Cloudflare Access with GitHub**: a self-hosted Access application on
  `strm.dev/_/*` (and `strm.dev/_`) with GitHub as the identity provider and a policy that admits
  one address. The Worker checks Access's signed token again (`src/worker/access.ts`: RS256 against
  the team's keys, issuer, audience, expiry, the one address), so a request that bypasses Access is
  refused. When the three values `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ACCESS_EMAIL` are set, the
  password is no longer accepted; with only some of them set, nobody gets in. They are secrets, so
  they stay out of this public repository.
- **Previews keep the password.** Access on the path does not cover `*.workers.dev`, and Access on
  the whole Worker would close the previews testers use. Previews have no `ACCESS_*` values, so the
  gate there is the Basic auth it always was.
- **The pages that are not public yet live under `/_/` on production** (built on 20 Dec): the lab
  (`/_/lab/`), the design system's catalogue (`/_/ui/`) and the work (`/_/work/`, empty until a
  project page is built). Astro does not build pages from a folder whose name starts with an
  underscore, so they are built at their own paths and a production build moves them after the build
  (`movedUnderPrivate`, `lib/stage-files.ts`): nothing is left at `/lab/`, `/ui/` or `/work/`, and
  the Worker serves `/_/...` only after the gate. Links between them go through `privateHref`
  (`lib/stage.ts`). Previews and local builds keep them at their own paths, open, as before: Jan and
  the agents work there. This replaces the flag of ADR 0017 (`showsLab`), which kept the lab off
  production altogether.
- **Documents that must not be in this repository** are a follow-up of their own (see Consequences);
  #409 is not finished until it is done.

## Options rejected

- **GitHub OAuth in the Worker.** A login route, the code exchange, a signed session cookie and its
  expiry, all written and kept here; a GitHub OAuth app allows one callback host, so previews would
  need their own. Access does the same at the edge with nothing to maintain. Kept as the fallback if
  Jan prefers everything in the repository.
- **Access on the whole Worker.** Closes every preview URL too, which testers use.
- **A separate hostname** (`admin.strm.dev`). One more record and certificate; the static pages
  would need a second Worker or a host switch in this one. The prefix does the same on one host.
- **Keeping Basic auth on production.** One shared password, typed into a browser prompt, no second
  factor; GitHub has Jan's two-factor and sessions.

## Consequences

- The source of a page built from this repository is public on GitHub even when the page is behind
  the gate. Documents that must stay private cannot live in the repository; they would be stored
  outside it (D1 or R2) and served by the Worker behind the same gate.
- Jan sets up Access once in the Zero Trust dashboard and puts the three secrets on the Worker; the
  steps are in `src/worker/README.md`.
