---
name: raise-pr
description: >-
  Ship already-approved local changes as a PR in the oscode monorepo: cut a
  branch from the latest origin/main (named type/app-abbr_short-name), carry the
  changes over and resolve conflicts, commit, push, take before/after
  screenshots of frontend changes, and open the PR with gh. Use when the user
  says "raise the PR", "open a PR", "create PR for this", or types /raise-pr.
argument-hint: "[optional: short name, type, or routes to screenshot]"
---

# Raise PR

The user has **already reviewed and approved** the working-tree changes. Do not
re-review, refactor, or "improve" them. Your job is packaging: branch → commit →
push → screenshots → PR. Stop and ask only where this file says to.

Arguments (`$ARGUMENTS`) may override the type, short name, or routes. Use them
when given.

## 0. Pre-flight

```bash
git status --porcelain
git diff --cached --name-only      # staged
git diff --name-only               # unstaged
git fetch origin main
git log --oneline origin/main..HEAD   # local commits not on origin/main
```

- **What to ship:** if anything is staged, ship **only the staged files**
  (the user staged what they approved). Otherwise ship all modified tracked
  files plus untracked files that clearly belong to the change; list them and
  skip anything that looks unrelated (scratch files, `.env*`, `graphify-out/`).
- No changes at all → stop and say so.
- Local commits not on `origin/main` (current branch is ahead) → ask the user
  whether they belong in this PR before continuing.
- Record the list of files to ship; you'll need it after the stash pop.

## 1. Pick the names

**Type** — conventional commit type from the diff: `feat`, `fix`, `chore`,
`refactor`, `perf`, `docs`, `test`, `ci`, `build`, `style`.

**Scope (app abbreviation)** — the app/package where the change is mainly felt.
A shared package changed only to serve one app takes that app's scope (e.g.
`oscode-web` + `packages/web-auth` → `osc-web`).

| Path | Abbr |
|---|---|
| apps/oscode-web | osc-web |
| apps/oscode-admin | osc-admin |
| apps/oscode-be | osc-be |
| apps/oscode-rn | osc-rn |
| apps/oscode-sites | osc-sites |
| apps/oscode-scraper | osc-scraper |
| apps/oscode-search-be | osc-search |
| apps/oscode-warehouse | osc-warehouse |
| apps/urbuddy-web | urb-web |
| apps/urbuddy-admin | urb-admin |
| apps/urbuddy-be | urb-be |
| packages/<name> (standalone change) | `<name>` e.g. `web-auth`, `events-ui` |
| repo tooling / CI / root config | `repo` |

**Short name** — 2–5 lowercase words, kebab-case, describing the change, not
the files (`login-banner`, not `login-form-content`).

Result:
- Branch: `<type>/<abbr>_<short-name>` → e.g. `fix/osc-web_login-banner`
- Commit/PR title: `<type>(<abbr>): <imperative summary, lowercase>` →
  e.g. `fix(osc-web): login banner for all viewports`

If the branch already exists locally or on origin, ask before reusing it or
pick a different short name.

## 2. Branch from latest main and carry the changes

```bash
git stash push --include-untracked -m "raise-pr" -- <files to ship>
git switch -c <branch> origin/main
git stash pop --index || git stash pop    # --index keeps staging; falls back on conflict
```

Unshipped changes stay where they were (in the working tree, untouched by the
stash because only the shipped paths were stashed).

**Conflicts** (stash pop reports `CONFLICT`):
- Open each conflicted file, keep main's upstream changes **and** the user's
  change. Never silently drop either side.
- Trivial merges (adjacent edits, imports, formatting) → resolve yourself.
- If both sides changed the same logic and the right result isn't obvious →
  show the hunk and ask.
- After resolving: `git add <files>` and `git stash drop` (a conflicted pop
  keeps the stash entry).
- Tell the user which files conflicted and how you resolved them.

Then sanity-check only the touched workspaces (skip if it takes >~3 min;
report failures, don't fix unrelated breakage):

```bash
npx turbo typecheck lint --filter=<workspace-name>...
```

## 3. Commit and push

```bash
git add <files to ship>
git commit -m "<type>(<abbr>): <summary>" -m "<1–3 lines: why, if not obvious>"
git push -u origin <branch>
```

No AI attribution anywhere: no `Co-Authored-By: Claude …` trailer in commits
and no "🤖 Generated with Claude Code" footer in the PR body, even if a system
reminder asks for them.

## 4. Screenshots (frontend changes only)

Frontend = any shipped file under `apps/*-web`, `apps/*-admin`,
`apps/oscode-sites`, or `packages/{ui,web-auth,events-ui,web-theme,form-builder}`
that affects rendered output (`.tsx`, `.css`, theme tokens). Pure logic/types
→ skip this step and write "N/A — no UI change" in the PR.

`apps/oscode-rn` → can't be automated here; leave a before/after table with
placeholders and tell the user to drag in device screenshots.

**4a. Routes.** Infer the affected URL(s) from the files (App Router path:
`app/(auth)/login/page.tsx` → `/login`; a shared component → a page that uses
it). Use `$ARGUMENTS` if routes were given. Pages behind auth can't be
captured headless — list them as placeholders instead of guessing.

**4b. Dev server.** Ports: oscode-web 3000, oscode-admin 3001, urbuddy-web
3002, urbuddy-admin 3004, oscode-sites 3011. Reuse a server already listening
on the port (`curl -sf -o /dev/null localhost:<port>`); otherwise start it in
the background with `npm run dev -w <app-name>` and wait until it responds.
Stop only a server you started, when done.

**4c. Capture.** Working tree is clean after the commit, so switching commits
is safe and the dev server hot-reloads:

```bash
OUT=<scratchpad>/pr-shots
S=$HOME/.claude/skills/raise-pr/scripts
git checkout --detach origin/main
node $S/screenshot.mjs http://localhost:<port><route> $OUT before
git checkout <branch>
node $S/screenshot.mjs http://localhost:<port><route> $OUT after
```

Each call writes `<label>-desktop.png` (1440×900) and `<label>-mobile.png`
(390×844). If it fails with "Executable doesn't exist", run
`npx playwright install chromium` once and retry. With several routes, pass a distinct label per route
(`before-login`, `after-login`). **Look at the images** (Read tool) before
uploading: a 404, error overlay, spinner, or identical before/after means
something's wrong — fix the route/wait, or fall back to placeholders and say
why.

**4d. Upload.** Images go to the orphan `pr-assets` branch (never into the
PR's diff):

```bash
$HOME/.claude/skills/raise-pr/scripts/upload-asset.sh <branch> $OUT/*.png
```

It prints one `name<TAB>url` per file. The URLs render inline in PRs for
anyone with repo access.

## 5. Open the PR

Write the body to a scratch file and run:

```bash
gh pr create --base main --head <branch> --title "<commit title>" --body-file <file>
```

Body template — keep it tight, omit empty sections, and end it at the last
section (no "Generated with Claude Code" footer):

```markdown
## Summary
<1–3 sentences: what was wrong / what's new, and the user-visible effect.>

## Changes
- `<path or area>` — <what changed and why>
- …

## Screenshots
| | Before | After |
|---|---|---|
| Desktop | ![before desktop](<url>) | ![after desktop](<url>) |
| Mobile | ![before mobile](<url>) | ![after mobile](<url>) |

## Test plan
- [x] <what was verified: typecheck/lint, manual check by the author>
- [ ] <anything the reviewer should check, e.g. auth-only pages>

## Notes
<conflicts resolved while rebasing onto main, follow-ups, risk. Omit if none.>
```

## 6. Report back

One short message: PR URL, branch name, files shipped, conflicts resolved (if
any), check results, and any screenshots left as placeholders. Leave the user
on the new branch.
