# Boots & Brotherhood Cup: Season 1 redesign, parallel build plan

Splits `TASK.md` Stage 7 between agents that work at the same time. **Status, 28 Dec: all nine tracks are built and merged.** `TASK.md` shows what is left.

The plan for the first build (27 Dec) is in this file's git history.

**Answer: 3 agents at a time**, plus the main session, which prepares, merges and checks.

## 1. Gantt chart

Minutes from "start". Estimates, based on the first build, which took about 2 hours of working time with 3 agents. Allow **3 to 5 hours** in total for failed tests, fixes and permission questions.

```
Minutes     0    15   30   45   60   75   90   105  120  135  150
            |----|----|----|----|----|----|----|----|----|----|
Main        [ S0 Prepare ]        [G1]      [G2]      [G3][ Final    ]
Agent A                  [T1 Awards ][T4 Gallery  ][T7 Private pages]
Agent B                  [T2 Look   ][T5 Home     ][T8 Public pages ]
Agent C                  [T3 Instant][T6 Teams    ][T9 3D trophies  ]
```

```mermaid
gantt
    title Season 1 redesign (hours:minutes from start)
    dateFormat HH:mm
    axisFormat %H:%M

    section Main session
    S0 Prepare shared parts            :crit, s0, 00:00, 30m
    G1 Merge and check                 :crit, g1, 00:55, 5m
    G2 Merge and check                 :crit, g2, 01:25, 5m
    G3 Merge and check                 :crit, g3, 01:55, 5m
    Final checks and review            :crit, fin, 02:00, 35m

    section Agent A
    T1 Awards                          :t1, 00:30, 25m
    T4 Gallery and backups             :t4, 01:00, 25m
    T7 Console, captain, admin pages   :t7, 01:30, 25m

    section Agent B
    T2 Look, scoreboard, points table  :crit, t2, 00:30, 25m
    T5 Home, film, moving matches      :crit, t5, 01:00, 25m
    T8 Matches, bracket, player pages  :crit, t8, 01:30, 25m

    section Agent C
    T3 Instant scores                  :t3, 00:30, 20m
    T6 Teams, rules, login rings       :t6, 01:00, 20m
    T9 3D trophies                     :t9, 01:30, 20m
```

## 2. Why 3 agents

- **There are three separate lines of work at any time.** Every page needs the new look first, so a fourth agent would mostly wait.
- **Browser tests take turns.** They share one test database, where only one match can be live at a time.
- **This laptop is nearly full.** Checked 28 Dec: 3 GB of 15.7 GB memory free, 8.8 GB of disk free.

| Free memory at start | Agents |
|---|---|
| 6 GB or more | 3 |
| 4 to 6 GB | 2: Agent C's tracks follow Agent A's |
| Under 4 GB | 1, or close other programs first |

Also needs at least 5 GB of free disk. The main session checks both before starting and tells the user.

## 3. Tracks

Each track owns its files. No other running track may edit them.

| Track | Branch | Tasks | Owns |
|---|---|---|---|
| S0 Main | `main` | 7.2, 7.3, colours in 7.4 | Everything. See section 4 |
| T1 A | `s1/awards` | 7.9 | `src/app/(public)/awards/`, `src/components/awards/`, `src/lib/server/awards.ts`, Man of the Match button in `src/components/console/` |
| T2 B | `s1/look` | 7.5, 7.6, shirt outlines in 7.4 | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/`, `shell/`, `rail/`, `views/scoreboard.tsx`, `views/table-view.tsx` |
| T3 C | `s1/instant` | 7.12, 7.13 | `src/app/api/live/`, `src/components/live/`, `src/lib/server/snapshot.ts` |
| T4 A | `s1/gallery` | 7.10, 7.11 | `src/app/(public)/gallery/`, `src/components/gallery/`, `src/lib/server/gallery.ts`, backup part of `src/lib/server/knockouts.ts`, `scripts/restore-backup.mjs` |
| T5 B | `s1/home` | 7.7, moving matches in 7.15 | `src/app/(public)/page.tsx`, `views/live-view.tsx`, `views/home-state.ts`, `views/fixtures.tsx`, `src/components/motion/` |
| T6 C | `s1/teams` | 7.8, 7.14b | `src/app/(public)/teams/`, `views/teams-view.tsx`, `views/team-view.tsx`, `src/app/(auth)/`, `src/components/auth/login-form.tsx`, `new-password-form.tsx` |
| T7 A | `s1/private-pages` | 7.14, private half | `src/app/console/`, `captain/`, `admin/`, `dashboard/` and their components, `src/components/gamble/` |
| T8 B | `s1/public-pages` | 7.14, public half; rest of 7.15 | Matches, match, player and leaders pages, other files in `views/`, `src/components/motion/`, `src/app/preview/` |
| T9 C | `s1/trophies` | 7.15b | `src/app/(public)/awards/[award]/`, `src/components/trophies/` |
| Final Main | `main` | 7.16, 7.17 | Everything |

**What each track needs:** T1 to T3 need S0. T4 to T6 need G1. T7 to T9 need G2. The final checks need G3.

**If time runs short,** drop T9, then the extras in T5 and T8, then T3. Never drop S0, T1, T2 or T7.

## 4. What the main session prepares first (S0)

Done alone, because these touch nearly every folder and would make agents break each other's work.

1. Commit this plan, check memory and disk, and save a local test backup.
2. **Remove the organizer role** everywhere (about 55 files) and prove it with tests.
3. **20-minute knockouts:** new lengths, new times, tests.
4. **All database structure in one go:** awards, gallery, live version number, hidden posters, shirt colours. Agents then share one test database that never changes shape under them.
5. Shared types, new colour names and fonts added beside the old ones, and Three.js installed.
6. Empty pages with menu links for Awards and Gallery, so no two agents need to edit the menu.
7. Run all tests, then create the three worktrees.

## 5. Worktrees and commits

```
alumni                         main      main session   port 3104
alumni\.claude\worktrees\a     Agent A   its branch     port 3101
alumni\.claude\worktrees\b     Agent B   its branch     port 3102
alumni\.claude\worktrees\c     Agent C   its branch     port 3103
```

The three folders are reused for all tracks and share one `node_modules`. Each gets its own copy of `.env.local`, which is never committed. The old, fully merged worktree `d` is removed.

**Commits**
- At least one for each task number, only when its own tests pass: `feat(awards): announce and withdraw winners (7.9)`
- Tests go in the same commit as the code they check.
- Agents commit only to their own branch. They never merge, and never upload anything.

**The automatic loop**, without asking the user between steps:
1. The agent builds, tests, commits, and reports what passed, failed or is unfinished.
2. The main session reads the changes and compares the pages with `designs/`.
3. It merges with `--no-ff`, then runs typecheck, lint, unit, database and browser tests on `main`.
4. If something fails, it goes back to the agent that wrote it. Nothing new starts on a broken `main`.
5. It ticks `TASK.md`, updates the worktrees from `main` and starts the next tracks.

**If it stops** (laptop sleeps, internet drops or a usage limit is reached), finished work is safe in commits. It continues from the last commit when the user says "continue".

## 6. Rules that prevent clashes

| Shared thing | Rule |
|---|---|
| Database structure | Only S0 changes tables. A track may add functions, in its own migration file: T1 `…0011`, T3 `…0012`, T4 `…0013`, T6 `…0014`. |
| Test database | One lock: one agent at a time runs database or browser tests. Only the main session resets it. |
| Browser tests | Each track updates the tests of the pages it owns, and runs only those. The full set runs at G1, G2, G3 and Final. |
| Packages, shared types, `.md` files | Only the main session. Agents ask. |
| Something needed in another track's file | Ask the main session. Don't edit it. |
| Other programs | Port 3000 and the user's other Docker projects are left alone. |
| Live site, live database, GitHub | No agent touches them. |

## 7. What still needs the user

**At the start**
- Close programs that aren't needed, plug the laptop in and stop it from sleeping.
- U15: any last changes to the designs.

**After the final checks, each only when the user approves**
1. Try the new site on this computer.
2. Back up the live database, update it, and put the new site live. This includes the three changes already waiting (7.1).
3. 7.18: load test on the live site.
4. Try it on real phones, then the mock match, clean start and freeze on 31 Dec.
5. Upload to GitHub, using the script. `designs/` holds the team posters, so faces and names would become public there too.

**Can be answered while it builds:** ground lights (U16), who runs matches (U17), players' agreement to posters (U18), name spellings (U19).
